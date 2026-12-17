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
