import { afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';

async function requestOverview(role?: string) {
  const headers = new Headers();
  if (role) {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: '1', role, isActive: true, tokenVersion: 0 }),
    }));
    const token = jwt.sign({ id: '1', role: 'admin', tokenVersion: 0 }, env.jwtSecret);
    headers.set('Authorization', 'Bearer ' + token);
  }
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(`http://127.0.0.1:${address.port}/api/dashboard/admin/overview`, { headers });
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
  }
}

function recent(rows: unknown[]) {
  const query = {
    select: () => query,
    sort: () => query,
    limit: () => query,
    lean: async () => rows,
  };
  return query;
}

describe('GET /api/dashboard/admin/overview', () => {
  afterEach(() => mock.restoreAll());

  it('requires authentication', async () => {
    assert.equal((await requestOverview()).status, 401);
  });

  for (const role of ['tenant', 'agent', 'owner']) {
    it(`denies a ${role} even with an admin token claim`, async () => {
      assert.equal((await requestOverview(role)).status, 403);
    });
  }

  it('returns platform totals and newest activity without private fields', async () => {
    mock.method(User, 'countDocuments', async () => 12);
    mock.method(Property, 'countDocuments', async (filter?: { status: string }) =>
      filter ? (filter.status === 'pending_approval' ? 2 : 0) : 8);
    const earlier = new Date('2026-01-01');
    const later = new Date('2026-01-02');
    mock.method(User, 'find', () => recent([{ _id: '1', name: 'Alex', email: 'private', createdAt: earlier }]));
    mock.method(Property, 'find', () => recent([{ _id: '2', title: 'Studio', createdAt: later }]));
    assert.deepEqual(await requestOverview('admin'), {
      status: 200,
      body: {
        stats: { totalUsers: 12, totalProperties: 8, pendingVerifications: 2 },
        recentActivity: [
          { id: 'property-2', event: 'Property added', label: 'Studio', createdAt: later.toISOString() },
          { id: 'user-1', event: 'User registered', label: 'Alex', createdAt: earlier.toISOString() },
        ],
      },
    });
  });

  it('preserves zero counts and empty activity', async () => {
    mock.method(User, 'countDocuments', async () => 0);
    mock.method(Property, 'countDocuments', async () => 0);
    mock.method(User, 'find', () => recent([]));
    mock.method(Property, 'find', () => recent([]));
    assert.deepEqual((await requestOverview('admin')).body, {
      stats: { totalUsers: 0, totalProperties: 0, pendingVerifications: 0 },
      recentActivity: [],
    });
  });
});
