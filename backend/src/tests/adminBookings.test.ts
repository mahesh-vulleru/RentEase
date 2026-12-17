import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, afterEach, before, describe, it, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Visit } from '../models/Visit.js';
import { Property } from '../models/Property.js';

describe('Admin visit bookings', () => {
  const id = '507f191e810c19729de860ea';
  let server: ReturnType<typeof app.listen>;
  let url: string;
  before(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    url = 'http://127.0.0.1:' + address.port + '/api/admin/bookings';
  });
  after(() => { server.close(); });
  afterEach(() => mock.restoreAll());

  function login(role = 'admin') {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'caller', role, isActive: true, tokenVersion: 0 }),
    }));
    const token = jwt.sign({ id: 'caller', role: 'admin', tokenVersion: 0 }, env.jwtSecret);
    return { headers: { Authorization: 'Bearer ' + token } };
  }

  function patch(action: string, body: object, options: RequestInit = {}) {
    return fetch(url + '/' + id + '/' + action, {
      method: 'PATCH', headers: { ...options.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  const slot = { property: id, visitDate: new Date('2026-01-01'), timeSlot: '10:00' };
  function prepare(status: string, matchedCount = 1, conflict = false) {
    mock.method(Visit, 'findById', () => ({
      select: () => ({ lean: async () => ({ _id: id, status, ...slot }) }),
    }));
    mock.method(Visit, 'exists', async () => conflict ? { _id: id } : null);
    return mock.method(Visit, 'updateOne', async () => ({ matchedCount }));
  }

  it('requires authenticated admins for both actions', async () => {
    const options = login('agent');
    for (const action of ['status', 'cancel']) {
      assert.equal((await patch(action, {})).status, 401);
      assert.equal((await patch(action, {}, options)).status, 403);
    }
  });

  for (const [previousStatus, status] of [
    ['Pending', 'Confirmed'], ['Confirmed', 'Completed'],
    ['Pending', 'Cancelled'], ['Confirmed', 'Cancelled'],
  ]) {
    it('records ' + previousStatus + ' to ' + status + ' with the authenticated admin', async () => {
      const write = prepare(previousStatus);
      const response = await patch(status === 'Cancelled' ? 'cancel' : 'status',
        { previousStatus, status, reason: '  Tenant request  ', changedBy: 'forged' }, login());
      assert.equal(response.status, 200);
      assert.equal(write.mock.callCount(), 1);
      const args: readonly unknown[] = write.mock.calls[0].arguments;
      assert.deepEqual(args[0], { _id: id, status: previousStatus, ...slot });
      const { changedAt } = (args[1] as { $push: { history: { changedAt: Date } } }).$push.history;
      assert.ok(changedAt instanceof Date);
      assert.deepEqual(args[1], {
        $set: { status },
        $push: { history: { previousStatus, status, changedAt, changedBy: 'caller', note: 'Tenant request' } },
      });
    });
  }

  for (const [previousStatus, status] of [
    ['Pending', 'Completed'], ['Confirmed', 'Confirmed'], ['Cancelled', 'Cancelled'],
    ['Completed', 'Cancelled'], ['Cancelled', 'Confirmed'], ['Completed', 'Confirmed'],
  ]) {
    it('blocks ' + previousStatus + ' to ' + status, async () => {
      const write = prepare(previousStatus);
      const response = await patch(status === 'Cancelled' ? 'cancel' : 'status', { status, reason: 'Request' }, login());
      assert.equal(response.status, 409);
      assert.equal(write.mock.callCount(), 0);
    });
  }

  it('requires a valid cancellation reason and prevents bypass via status', async () => {
    const options = login();
    const write = prepare('Pending');
    for (const reason of [undefined, null, '  ', 42, 'x'.repeat(1001)]) {
      assert.equal((await patch('cancel', { reason }, options)).status, 400);
    }
    for (const status of ['Pending', 'Cancelled', 'Unknown']) {
      assert.equal((await patch('status', { status }, options)).status, 400);
    }
    assert.equal(write.mock.callCount(), 0);
  });

  it('blocks a conflicting confirmed slot', async () => {
    const write = prepare('Pending', 1, true);
    assert.equal((await patch('status', { status: 'Confirmed' }, login())).status, 409);
    assert.equal(write.mock.callCount(), 0);
  });

  it('reports a conflict if a concurrent cancellation already won', async () => {
    prepare('Pending', 0);
    assert.equal((await patch('cancel', { reason: 'Tenant request' }, login())).status, 409);
  });

  it('requires authentication for list and details', async () => {
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await fetch(url + '/' + id)).status, 401);
  });

  for (const role of ['owner', 'tenant', 'agent']) {
    it('denies both endpoints to ' + role + ' despite an admin claim', async () => {
      const options = login(role);
      assert.equal((await fetch(url, options)).status, 403);
      assert.equal((await fetch(url + '/' + id, options)).status, 403);
    });
  }

  it('rejects invalid dates, filters, pagination and identifiers', async () => {
    const options = login();
    for (const path of ['?page=0', '?page=2.5', '?limit=101', '?limit=0', '?status=other',
      '?from=2026-02-29', '?to=wrong', '?from=2026-01-02&to=2026-01-01',
      '?search=a&search=b', '?search=' + 'a'.repeat(101), '/bad-id']) {
      assert.equal((await fetch(url + path, options)).status, 400, path);
    }
  });

  it('uses inclusive UTC dates, literal search and status-specific pagination', async () => {
    const query = {
      select: () => query, populate: () => query, sort: () => query,
      skip: mock.fn((_n: number) => query), limit: mock.fn((_n: number) => query),
      lean: async () => [{ _id: id, status: 'Pending' }],
    };
    mock.method(Property, 'distinct', async () => [id]);
    const find = mock.method(Visit, 'find', () => query);
    mock.method(Visit, 'aggregate', async () => [{ _id: 'Pending', count: 11 }, { _id: 'Completed', count: 5 }]);
    const response = await fetch(url + '?from=2026-01-01&to=2026-01-01&search=A.B&status=Pending&page=2&limit=10', login());
    assert.equal(response.status, 200);
    const args: readonly unknown[] = find.mock.calls[0].arguments;
    assert.deepEqual(args[0], {
      createdAt: { $gte: new Date('2026-01-01'), $lt: new Date('2026-01-02') },
      status: 'Pending',
      $or: [{ tenantName: /A\.B/i }, { tenantEmail: /A\.B/i }, { property: { $in: [id] } },
        { $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: /A\.B/i } } }],
    });
    assert.deepEqual(query.skip.mock.calls[0].arguments, [10]);
    assert.deepEqual(query.limit.mock.calls[0].arguments, [10]);
    assert.deepEqual(await response.json(), {
      bookings: [{ _id: id, status: 'Pending' }], page: 2, total: 11, totalPages: 2,
      counts: { Pending: 11, Completed: 5, Confirmed: 0, Cancelled: 0 },
    });
  });

  it('returns stored history and handles missing bookings', async () => {
    const booking = { _id: id, history: [{ status: 'Pending', note: 'Requested' }] };
    const options = login();
    mock.method(Visit, 'findById', (key: string) => {
      const query = {
        select: () => query, populate: () => query, lean: async () => key === id ? booking : null,
      };
      return query;
    });
    const response = await fetch(url + '/' + id, options);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { booking });
    assert.equal((await fetch(url + '/' + '0'.repeat(24), options)).status, 404);
  });
});
