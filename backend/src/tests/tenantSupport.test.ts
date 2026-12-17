import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, afterEach, before, describe, it, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { TenantMessage } from '../models/TenantMessage.js';
import { Visit } from '../models/Visit.js';
import { Lead } from '../models/Lead.js';

describe('Admin tenant support', () => {
  const id = '507f191e810c19729de860ea';
  const issue = '507f191e810c19729de860eb';
  const tenant = { id, name: 'Taylor', email: 'tenant@example.com', isActive: true };
  let server: ReturnType<typeof app.listen>;
  let url: string;
  before(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    url = 'http://127.0.0.1:' + address.port + '/api/admin/tenant-support/' + id;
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

  function write(headers: HeadersInit, path: string, body: object) {
    return fetch(url + path, {
      method: path === '/notes' ? 'POST' : 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  }

  for (const role of ['', 'tenant', 'owner', 'agent']) {
    it('denies reads and writes to ' + (role || 'anonymous users'), async () => {
      const headers: HeadersInit = role ? login(role) : {};
      const code = role ? 403 : 401;
      assert.equal((await fetch(url, { headers })).status, code);
      assert.equal((await write(headers, '/notes', {})).status, code);
      assert.equal((await write(headers, '/issues/' + issue, {})).status, code);
    });
  }

  it('validates sections, pagination, note limits and status transitions', async () => {
    const headers = login();
    for (const query of ['?section=private', '?page=0', '?page=1.2']) {
      assert.equal((await fetch(url + query, { headers })).status, 400);
    }
    for (const note of [undefined, ' ', 42, 'x'.repeat(1001)]) {
      assert.equal((await write(headers, '/notes', { note })).status, 400);
      assert.equal((await write(headers, '/issues/' + issue, { previousStatus: 'sent', status: 'resolved', note })).status, 400);
    }
    assert.equal((await write(headers, '/issues/' + issue, { previousStatus: 'resolved', status: 'sent' })).status, 400);
    assert.equal((await write(headers, '/issues/bad', { previousStatus: 'sent', status: 'acknowledged' })).status, 400);
  });

  it('keeps audit fields out of default tenant queries', () => {
    assert.equal(TenantMessage.schema.path('supportHistory').options.select, false);
    assert.equal(User.schema.path('adminHistory').options.select, false);
  });

  it('returns only tenant contact fields and support notes, with no caching', async () => {
    const find = mock.method(User, 'findOne', () => ({
      select: async () => ({ ...tenant, password: 'private', adminHistory: [
        { action: 'suspend', reason: 'private' }, { action: 'supportNote', actor: 'caller', reason: 'Follow up' },
      ] }),
    }));
    const response = await fetch(url + '?section=notes', { headers: login() });
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(find.mock.calls[0].arguments, [{ _id: id, role: 'tenant' }]);
    assert.deepEqual(await response.json(), { section: 'notes', tenant, items: [{ actor: 'caller', note: 'Follow up' }], hasMore: false });
  });

  it('never reads another account role as a tenant', async () => {
    mock.method(User, 'findOne', () => ({ select: async () => null }));
    assert.equal((await fetch(url, { headers: login() })).status, 404);
  });

  it('matches bookings and enquiries by the stored email and issues by tenant ID', async () => {
    const headers = login();
    mock.method(User, 'findOne', () => ({ select: async () => tenant }));
    const query = {
      select: () => query, populate: () => query, sort: () => query, skip: () => query,
      limit: () => query, lean: async () => [],
    };
    const visits = mock.method(Visit, 'find', () => query);
    const leads = mock.method(Lead, 'find', () => query);
    const messages = mock.method(TenantMessage, 'find', () => query);
    for (const section of ['issues', 'bookings', 'enquiries']) {
      const response = await fetch(url + '?section=' + section + '&email=other', { headers });
      assert.deepEqual(await response.json(), { section, tenant, items: [], hasMore: false });
    }
    assert.deepEqual(visits.mock.calls[0].arguments, [{ tenantEmail: tenant.email }]);
    assert.deepEqual(leads.mock.calls[0].arguments, [{ email: tenant.email }]);
    assert.deepEqual(messages.mock.calls[0].arguments, [{ tenant: id }]);
  });

  it('records internal notes with the signed-in admin', async () => {
    const save = mock.method(User, 'updateOne', async () => ({ matchedCount: 1 }));
    const response = await write(login(), '/notes', { note: '  Follow up ', actor: 'forged' });
    assert.equal(response.status, 201);
    const args: readonly unknown[] = save.mock.calls[0].arguments;
    const at = (args[1] as { $push: { adminHistory: { at: Date } } }).$push.adminHistory.at;
    assert.ok(at instanceof Date);
    assert.deepEqual(args[0], { _id: id, role: 'tenant' });
    assert.deepEqual(args[1], { $push: { adminHistory: { action: 'supportNote', actor: 'caller', reason: 'Follow up', at, fields: [] } } });
  });

  it('resolves only the specified tenant issue and audits the write atomically', async () => {
    mock.method(User, 'exists', async () => ({ _id: id }));
    const save = mock.method(TenantMessage, 'updateOne', async () => ({ matchedCount: 1 }));
    const change = { previousStatus: 'sent', status: 'resolved', note: 'Access restored' };
    const response = await write(login(), '/issues/' + issue, { ...change, actor: 'forged' });
    assert.equal(response.status, 200);
    const args: readonly unknown[] = save.mock.calls[0].arguments;
    const at = (args[1] as { $push: { supportHistory: { at: Date } } }).$push.supportHistory.at;
    assert.ok(at instanceof Date);
    assert.deepEqual(args[0], { _id: issue, tenant: id, status: 'sent' });
    assert.deepEqual(args[1], { $set: { status: 'resolved' }, $push: { supportHistory: { ...change, actor: 'caller', at } } });
  });

  it('rejects a stale or unrelated issue', async () => {
    mock.method(User, 'exists', async () => ({ _id: id }));
    mock.method(TenantMessage, 'updateOne', async () => ({ matchedCount: 0 }));
    const response = await write(login(), '/issues/' + issue, { previousStatus: 'resolved', status: 'acknowledged' });
    assert.equal(response.status, 409);
  });
});
