import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, afterEach, before, describe, it, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

describe('GET /api/dashboard/admin/health', () => {
  let server: ReturnType<typeof app.listen>;
  let url: string;
  before(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    url = 'http://127.0.0.1:' + address.port + '/api/dashboard/admin/health';
  });
  after(() => { server.close(); });
  afterEach(() => mock.restoreAll());

  function request(role: string) {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'caller', role, isActive: true, tokenVersion: 0 }),
    }));
    const token = jwt.sign({ id: 'caller', role: 'admin', tokenVersion: 0 }, env.jwtSecret);
    return fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  }

  async function withDatabase(command: () => Promise<{ ok: number }>) {
    const connection = mongoose.connection;
    const original = Object.getOwnPropertyDescriptors(connection);
    Object.defineProperties(connection, {
      readyState: { value: 1, configurable: true },
      db: { value: { command }, configurable: true },
    });
    try {
      return await request('admin');
    } finally {
      for (const key of ['readyState', 'db'] as const) {
        if (original[key]) Object.defineProperty(connection, key, original[key]);
        else Reflect.deleteProperty(connection, key);
      }
    }
  }

  it('requires a session', async () => {
    assert.equal((await fetch(url)).status, 401);
  });

  for (const role of ['tenant', 'owner', 'agent']) {
    it('denies ' + role + ' even with an admin token claim', async () => {
      assert.equal((await request(role)).status, 403);
    });
  }

  it('returns only safe metrics after a successful ping', async () => {
    const ping = mock.fn(async () => ({ ok: 1 }));
    const response = await withDatabase(ping);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(ping.mock.calls[0].arguments, [{ ping: 1 }, { timeoutMS: 2000 }]);
    const { uptimeSeconds, checkedAt, ...result } = await response.json();
    assert.ok(Number.isInteger(uptimeSeconds) && uptimeSeconds >= 0 && uptimeSeconds <= process.uptime());
    assert.equal(new Date(checkedAt).toISOString(), checkedAt);
    assert.deepEqual(result, { api: 'healthy', mongodb: 'healthy', status: 'healthy', alerts: [] });
  });

  it('reports a disconnected database without reporting an API outage', async () => {
    const response = await request('admin');
    const result = await response.json();
    assert.equal(result.api, 'healthy');
    assert.equal(result.mongodb, 'unavailable');
    assert.equal(result.status, 'degraded');
    assert.equal(result.alerts.length, 1);
  });

  it('reports ping failures without returning driver details', async () => {
    const response = await withDatabase(async () => { throw new Error('private driver details'); });
    const result = await response.json();
    assert.equal(result.status, 'degraded');
    assert.equal(result.mongodb, 'unavailable');
    assert.equal(result.alerts.length, 1);
    assert.doesNotMatch(JSON.stringify(result), /private driver details/);
  });
});
