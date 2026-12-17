import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, afterEach, before, describe, it, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

const account = {
  id: '507f191e810c19729de860ea', name: 'Taylor', email: 't+1@example.com',
  role: 'tenant', isActive: false, createdAt: '2026-01-01T00:00:00.000Z',
};
const record = { ...account, phone: '1234567890', password: 'hidden', resetPasswordTokenHash: 'hidden', tokenVersion: 3 };

describe('Admin users API', () => {
  let server: ReturnType<typeof app.listen>;
  let url: string;
  before(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    url = 'http://127.0.0.1:' + address.port + '/api/admin/users';
  });
  after(() => { server.close(); });
  afterEach(() => mock.restoreAll());

  function authenticate(role = 'admin', target: typeof record | null = record) {
    mock.method(User, 'findById', (id: string) => ({
      select: async () => id === 'caller' ? { id, role, isActive: true, tokenVersion: 0 } : target,
    }));
    const token = jwt.sign({ id: 'caller', role: 'admin', tokenVersion: 0 }, env.jwtSecret);
    return { headers: { Authorization: 'Bearer ' + token } };
  }

  const input = { name: ' Taylor ', email: ' T+1@example.com ', phone: '1234567890', role: 'tenant' };
  function write(method: 'POST' | 'PATCH', body: object, options: RequestInit = {}) {
    return fetch(url + (method === 'POST' ? '' : '/' + account.id), {
      method, headers: { ...options.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  for (const method of ['POST', 'PATCH'] as const) {
    it('requires a session for ' + method, async () => {
      assert.equal((await write(method, input)).status, 401);
    });
    for (const role of ['owner', 'agent', 'tenant']) {
      it('denies ' + method + ' to ' + role, async () => {
        assert.equal((await write(method, input, authenticate(role))).status, 403);
      });
    }
  }

  it('rejects invalid fields, admin creation and attempts to change privileges', async () => {
    const auth = authenticate();
    for (const fields of [{ name: ' A ' }, { email: 'invalid' }, { phone: '-------' },
      { role: 'admin' }, { role: 'other' }, { password: 'injected' }, { isActive: false }]) {
      assert.equal((await write('POST', { ...input, ...fields }, auth)).status, 400);
      assert.equal((await write('PATCH', fields, auth)).status, 400);
    }
    assert.equal((await write('PATCH', { role: 'owner' }, auth)).status, 400);
    assert.equal((await write('PATCH', {}, auth)).status, 400);
  });

  it('normalizes creation, records the admin and returns no credentials', async () => {
    const create = mock.method(User, 'create', async () => record);
    const response = await write('POST', input, authenticate());
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { user: account, passwordSetup: 'reset-required' });
    const args: readonly unknown[] = create.mock.calls[0].arguments;
    const created = args[0] as { email: string; name: string; adminHistory: { actor: string; action: string; at: Date }[] };
    assert.equal(created.email, account.email);
    assert.equal(created.name, account.name);
    assert.equal(created.adminHistory[0].actor, 'caller');
    assert.equal(created.adminHistory[0].action, 'created');
    assert.ok(created.adminHistory[0].at instanceof Date);
  });

  it('saves changes and audit fields together and revokes stale email credentials', async () => {
    const email = 'new@example.com';
    const update = mock.method(User, 'findOneAndUpdate', () => ({
      select: async () => ({ ...record, email }),
    }));
    const response = await write('PATCH', { email, name: account.name }, authenticate());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { user: { ...account, email, phone: record.phone } });
    const args: readonly unknown[] = update.mock.calls[0].arguments;
    const change = args[1] as { $push: { adminHistory: { at: Date } } };
    const at = change.$push.adminHistory.at;
    assert.ok(at instanceof Date);
    assert.deepEqual(change, {
      $set: { email }, $inc: { tokenVersion: 1 },
      $unset: { resetPasswordTokenHash: 1, resetPasswordExpiresAt: 1 },
      $push: { adminHistory: { action: 'updated', actor: 'caller', fields: ['email'], at } },
    });
  });

  it('protects admin recovery email addresses', async () => {
    const auth = authenticate('admin', { ...record, role: 'admin' });
    assert.equal((await write('PATCH', { email: 'new@example.com' }, auth)).status, 403);
  });

  it('returns 404 on a missing edit target', async () => {
    assert.equal((await write('PATCH', { name: 'New name' }, authenticate('admin', null))).status, 404);
  });

  it('handles duplicate email index conflicts on creation and update', async () => {
    const duplicate = async () => { throw Object.assign(new Error('internal'), { code: 11000 }); };
    mock.method(User, 'create', duplicate);
    mock.method(User, 'findOneAndUpdate', () => ({ select: duplicate }));
    const auth = authenticate();
    assert.equal((await write('POST', input, auth)).status, 409);
    assert.equal((await write('PATCH', { email: 'taken@example.com' }, auth)).status, 409);
  });

  for (const path of ['', '/' + account.id]) {
    it('requires login for GET /admin/users' + path, async () => {
      assert.equal((await fetch(url + path)).status, 401);
    });
    for (const role of ['agent', 'owner', 'tenant']) {
      it('rejects ' + role + ' on GET /admin/users' + path, async () => {
        assert.equal((await fetch(url + path, authenticate(role))).status, 403);
      });
    }
  }

  it('rejects invalid query parameters and malformed IDs', async () => {
    const auth = authenticate();
    for (const path of ['?page=0', '?limit=101', '?page=1.5', '?role=other', '?status=yes',
      '?search=a&search=b', '?search=' + 'a'.repeat(101), '/bad-id']) {
      assert.equal((await fetch(url + path, auth)).status, 400, path);
    }
  });

  it('applies literal search, filters and pagination and returns only summary fields', async () => {
    const query = {
      select: () => query, sort: () => query,
      skip: mock.fn((_offset: number) => query),
      limit: mock.fn(async (_size: number) => [record]),
    };
    const find = mock.method(User, 'find', () => query);
    const count = mock.method(User, 'countDocuments', async () => 11);
    const response = await fetch(url + '?search=T%2B1&role=tenant&status=inactive&page=2&limit=10', authenticate());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { users: [account], page: 2, limit: 10, total: 11, totalPages: 2 });
    const filter = { role: 'tenant', isActive: false, $or: [{ name: /T\+1/i }, { email: /T\+1/i }] };
    assert.deepEqual(find.mock.calls[0].arguments, [filter]);
    assert.deepEqual(count.mock.calls[0].arguments, [filter]);
    assert.deepEqual(query.skip.mock.calls[0].arguments, [10]);
    assert.deepEqual(query.limit.mock.calls[0].arguments, [10]);
  });

  it('omits authentication fields from details', async () => {
    const response = await fetch(url + '/' + account.id, authenticate());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { user: { ...account, phone: record.phone } });
  });

  it('returns 404 for a missing account', async () => {
    assert.equal((await fetch(url + '/' + account.id, authenticate('admin', null))).status, 404);
  });
});
