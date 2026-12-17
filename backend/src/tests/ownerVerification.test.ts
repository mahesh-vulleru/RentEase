import { after, afterEach, before, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

describe('Owner verification', () => {
  const id = '507f191e810c19729de860ea';
  const submittedAt = '2026-01-01T00:00:00.000Z';
  let server: ReturnType<typeof app.listen>;
  let url: string;
  before(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    url = 'http://127.0.0.1:' + address.port + '/api/admin/owner-verifications';
  });
  after(() => { server.close(); });
  afterEach(() => mock.restoreAll());

  function login(role = 'admin') {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'caller', role, isActive: true, tokenVersion: 0 }),
    }));
    const token = jwt.sign({ id: 'caller', role: 'admin', tokenVersion: 0 }, env.jwtSecret);
    return { Authorization: 'Bearer ' + token };
  }

  function decide(headers: Record<string, string>, decision: string, reason?: unknown) {
    return fetch(url + '/' + id, {
      method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, submittedAt, reason, reviewer: 'forged' }),
    });
  }

  for (const role of ['', 'owner', 'agent', 'tenant']) {
    it('denies list, documents and decisions to ' + (role || 'anonymous users'), async () => {
      const headers: Record<string, string> = role ? login(role) : {};
      const code = role ? 403 : 401;
      assert.equal((await fetch(url, { headers })).status, code);
      assert.equal((await fetch(url + '/' + id, { headers })).status, code);
      assert.equal((await decide(headers, 'verified')).status, code);
    });
  }

  it('rejects missing submissions and non-owner uploads', async () => {
    const path = new URL('/api/v1/owner/verification', url);
    assert.equal((await fetch(path, { method: 'POST', headers: login('tenant') })).status, 403);
    mock.restoreAll();
    assert.equal((await fetch(path, { method: 'POST', headers: login('owner') })).status, 400);
  });

  it('counts unsubmitted owners separately and keeps the list free of documents', async () => {
    const query = {
      select: () => query, sort: () => query, skip: () => query,
      limit: async () => [{ id, name: 'Owner', verificationDocuments: [], password: 'private' }],
    };
    const find = mock.method(User, 'find', () => query);
    mock.method(User, 'countDocuments', async () => 1);
    mock.method(User, 'aggregate', async () => [{ _id: null, count: 1 }, { _id: 'pending', count: 2 }]);
    const response = await fetch(url + '?status=not_submitted', { headers: login() });
    assert.equal(response.status, 200);
    assert.deepEqual(find.mock.calls[0].arguments, [{ role: 'owner', verificationStatus: null }]);
    assert.deepEqual(await response.json(), {
      owners: [{ id, name: 'Owner', status: 'not_submitted' }],
      counts: { total: 3, pending: 2, verified: 0, rejected: 0 }, total: 1, totalPages: 1,
    });
  });

  it('limits private details to owners and disables caching', async () => {
    const find = mock.method(User, 'findOne', () => ({
      select: async () => ({ id, verificationStatus: 'pending', password: 'private', tokenVersion: 2 }),
    }));
    const response = await fetch(url + '/' + id, { headers: login() });
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(find.mock.calls[0].arguments, [{ _id: id, role: 'owner' }]);
    assert.deepEqual(await response.json(), { id, status: 'pending', documents: [], reviews: [] });
  });

  it('validates decisions, reasons and filters', async () => {
    const headers = login();
    const write = mock.method(User, 'updateOne', async () => ({ matchedCount: 1 }));
    for (const reason of [undefined, null, 1, '  ', 'x'.repeat(1001)]) {
      assert.equal((await decide(headers, 'rejected', reason)).status, 400);
    }
    assert.equal((await decide(headers, 'pending')).status, 400);
    for (const path of ['?page=0', '?status=invalid', '/bad-id']) {
      assert.equal((await fetch(url + path, { headers })).status, 400);
    }
    assert.equal(write.mock.callCount(), 0);
  });

  for (const decision of ['verified', 'rejected']) {
    it('records ' + decision + ' with reviewer, reason and timestamp atomically', async () => {
      const write = mock.method(User, 'updateOne', async () => ({ matchedCount: 1 }));
      const response = await decide(login(), decision, '  Review note  ');
      assert.equal(response.status, 200);
      const args: readonly unknown[] = write.mock.calls[0].arguments;
      const reviewedAt = (args[1] as { $push: { verificationReviews: { reviewedAt: Date } } }).$push.verificationReviews.reviewedAt;
      assert.ok(reviewedAt instanceof Date);
      assert.deepEqual(args[0], {
        _id: id, role: 'owner', verificationStatus: 'pending', verificationSubmittedAt: new Date(submittedAt),
        'verificationDocuments.0': { $exists: true },
      });
      assert.deepEqual(args[1], {
        $set: { verificationStatus: decision },
        $push: { verificationReviews: {
          reviewer: 'caller', decision, reason: 'Review note', submittedAt: new Date(submittedAt), reviewedAt,
        } },
      });
    });
  }

  it('rejects stale, missing or already reviewed submissions', async () => {
    mock.method(User, 'updateOne', async () => ({ matchedCount: 0 }));
    assert.equal((await decide(login(), 'verified')).status, 409);
  });
});
