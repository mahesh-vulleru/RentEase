import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, afterEach, before, describe, it, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';

const id = '507f191e810c19729de860ea';
const updatedAt = '2026-01-01T00:00:00.000Z';
const reviewer = '507f191e810c19729de860eb';

describe('Property verification', () => {
  let server: ReturnType<typeof app.listen>;
  let url: string;
  before(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    url = 'http://127.0.0.1:' + address.port + '/api/admin/properties';
  });
  after(() => { server.close(); });
  afterEach(() => mock.restoreAll());

  function login(role = 'admin') {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: reviewer, role, isActive: true, tokenVersion: 0 }),
    }));
    const token = jwt.sign({ id: reviewer, role: 'admin', tokenVersion: 0 }, env.jwtSecret);
    return { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  }

  function moderate(headers: HeadersInit, decision: string, reason?: unknown) {
    return fetch(url + '/' + id + '/verification', {
      method: 'PATCH', headers,
      body: JSON.stringify({ decision, reason, updatedAt, reviewedBy: 'forged' }),
    });
  }

  it('requires login for both operations', async () => {
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await moderate({}, 'approved')).status, 401);
  });

  for (const role of ['tenant', 'owner', 'agent']) {
    it('denies queue and moderation access to ' + role, async () => {
      const headers = login(role);
      assert.equal((await fetch(url, { headers })).status, 403);
      assert.equal((await moderate(headers, 'approved')).status, 403);
    });
  }

  it('validates filters, decisions and mandatory rejection reasons before writing', async () => {
    const headers = login();
    const write = mock.method(Property, 'updateOne', async () => ({ matchedCount: 1 }));
    for (const query of ['?status=available', '?type=other', '?page=0']) {
      assert.equal((await fetch(url + query, { headers })).status, 400);
    }
    assert.equal((await moderate(headers, 'available')).status, 400);
    for (const reason of [undefined, '   ', 42, 'a'.repeat(1001)]) {
      assert.equal((await moderate(headers, 'rejected', reason)).status, 400);
    }
    assert.equal(write.mock.callCount(), 0);
  });

  it('filters by recorded decision, type and literal search and paginates on the server', async () => {
    const query = {
      select: () => query, populate: () => query, sort: () => query,
      skip: mock.fn((_n: number) => query), limit: mock.fn((_n: number) => query),
      lean: async () => [],
    };
    const find = mock.method(Property, 'find', () => query);
    const count = mock.method(Property, 'countDocuments', async () => 0);
    const response = await fetch(url + '?status=approved&type=house&search=A.B&page=2', { headers: login() });
    assert.equal(response.status, 200);
    const filter = { decision: 'approved', type: 'house',
      $or: [{ title: /A\.B/i }, { 'address.city': /A\.B/i }, { 'address.street': /A\.B/i }] };
    assert.deepEqual(find.mock.calls[0].arguments, [filter]);
    assert.deepEqual(count.mock.calls[0].arguments, [filter]);
    assert.deepEqual(query.skip.mock.calls[0].arguments, [10]);
    assert.deepEqual(query.limit.mock.calls[0].arguments, [10]);
    assert.deepEqual(await response.json(), { properties: [], total: 0, totalPages: 0 });
  });

  for (const decision of ['approved', 'rejected']) {
    it('records the authenticated reviewer, timestamp and ' + decision + ' decision atomically', async () => {
      const write = mock.method(Property, 'updateOne', async () => ({ matchedCount: 1 }));
      const response = await moderate(login(), decision, '  Missing photos  ');
      assert.equal(response.status, 200);
      const [filter, update]: readonly unknown[] = write.mock.calls[0].arguments;
      assert.deepEqual(filter, { _id: id, status: 'pending_approval', updatedAt: new Date(updatedAt) });
      const { reviewedAt, ...fields } = (update as { $set: { reviewedAt: Date } }).$set;
      assert.ok(reviewedAt instanceof Date);
      assert.deepEqual(fields, {
        decision, reviewedBy: reviewer, status: decision === 'approved' ? 'available' : 'rejected',
        ...(decision === 'rejected' && { rejectionReason: 'Missing photos' }),
      });
    });
  }

  it('reports a conflict when a listing changed or was already reviewed', async () => {
    mock.method(Property, 'updateOne', async () => ({ matchedCount: 0 }));
    assert.equal((await moderate(login(), 'approved')).status, 409);
  });

  it('prevents publishing a pending listing through a regular property update', async () => {
    const write = mock.method(Property, 'findOneAndUpdate', async () => null);
    const response = await fetch(new URL('/api/properties/' + id, url), {
      method: 'PUT', headers: login('owner'),
      body: JSON.stringify({ status: 'available', decision: 'approved', $unset: { reviewedAt: 1 } }),
    });
    assert.equal(response.status, 404);
    const [filter, update] = write.mock.calls[0].arguments;
    assert.deepEqual(filter, { _id: id, status: { $nin: ['pending_approval', 'rejected'] } });
    assert.deepEqual(update, { $set: { status: 'available' } });
  });
});
