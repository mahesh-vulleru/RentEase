import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, afterEach, before, describe, it, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { Property } from '../models/Property.js';
import { User } from '../models/User.js';

describe('Flagged properties', () => {
  const propertyId = '507f191e810c19729de860ea';
  const id = '507f191e810c19729de860eb';
  const actor = '507f191e810c19729de860ec';
  let server: ReturnType<typeof app.listen>;
  let url: string;
  before(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    url = 'http://127.0.0.1:' + address.port + '/api/admin/properties/reports';
  });
  after(() => { server.close(); });
  afterEach(() => mock.restoreAll());

  function login(role = 'admin') {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: actor, role, isActive: true, tokenVersion: 0 }),
    }));
    const token = jwt.sign({ id: actor, role: 'admin', tokenVersion: 0 }, env.jwtSecret);
    return { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  }
  function act(headers: HeadersInit, action: string, reason?: unknown, previousStatus = 'pending') {
    return fetch(url + '/' + id, {
      method: 'PATCH', headers,
      body: JSON.stringify({ propertyId, action, previousStatus, reason, actor: 'forged' }),
    });
  }

  for (const role of ['', 'tenant', 'owner', 'agent']) {
    it('denies admin report access to ' + (role || 'anonymous users'), async () => {
      const headers: HeadersInit = role ? login(role) : {};
      const expected = role ? 403 : 401;
      assert.equal((await fetch(url, { headers })).status, expected);
      assert.equal((await act(headers, 'review')).status, expected);
    });
  }

  it('uses the authenticated reporter and excludes reports from ordinary queries', async () => {
    assert.equal(Property.schema.path('reports').options.select, false);
    const save = mock.method(Property, 'updateOne', async () => ({ matchedCount: 1 }));
    const path = new URL('/api/properties/' + propertyId + '/reports', url);
    const headers = login('tenant');
    assert.equal((await fetch(path, { method: 'POST', headers, body: '{}' })).status, 400);
    const response = await fetch(path, { method: 'POST', headers,
      body: JSON.stringify({ reason: '  Incorrect location ', reporter: 'forged' }) });
    assert.equal(response.status, 201);
    assert.doesNotMatch(await response.text(), new RegExp(actor));
    const args: readonly unknown[] = save.mock.calls[0].arguments;
    const report = (args[1] as { $push: { reports: { reporter: string; reason: string } } }).$push.reports;
    assert.equal(report.reporter, actor);
    assert.equal(report.reason, 'Incorrect location');
  });

  it('applies literal search, pagination and status filters without projecting reporter IDs', async () => {
    const aggregate = mock.method(Property, 'aggregate', async () => [{
      counts: [{ _id: 'pending', count: 11 }, { _id: 'resolved', count: 2 }], matches: [{ total: 11 }], reports: [],
    }]);
    const response = await fetch(url + '?status=pending&search=A.B&page=2', { headers: login() });
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), {
      counts: { total: 13, pending: 11, reviewed: 0, resolved: 2 }, total: 11, totalPages: 2, reports: [],
    });
    const args: readonly unknown[] = aggregate.mock.calls[0].arguments;
    assert.doesNotMatch(JSON.stringify(args), /reporter/);
    const stages = (args[0] as { $facet: { reports: unknown[] } }[])[4].$facet.reports;
    assert.deepEqual(stages[0], { $match: { status: 'pending', $or: [{ title: /A\.B/i }, { owner: /A\.B/i }, { reason: /A\.B/i }] } });
    assert.deepEqual(stages.slice(2), [{ $skip: 10 }, { $limit: 10 }]);
  });

  it('validates filters, actions and mandatory dismissal reasons', async () => {
    const headers = login();
    const write = mock.method(Property, 'updateOne', async () => ({ matchedCount: 1 }));
    for (const query of ['?page=0', '?status=invalid', '?search=a&search=b']) {
      assert.equal((await fetch(url + query, { headers })).status, 400);
    }
    for (const value of [undefined, '  ', 42, 'x'.repeat(1001)]) {
      assert.equal((await act(headers, 'dismiss', value)).status, 400);
    }
    assert.equal((await act(headers, 'delete')).status, 400);
    assert.equal((await act(headers, 'review', '', 'resolved')).status, 409);
    assert.equal(write.mock.callCount(), 0);
  });

  for (const action of ['review', 'resolve', 'dismiss']) {
    it('audits ' + action + ' and matches the prior state', async () => {
      const save = mock.method(Property, 'updateOne', async () => ({ matchedCount: 1 }));
      const response = await act(login(), action, ' Checked ');
      assert.equal(response.status, 200);
      const args: readonly unknown[] = save.mock.calls[0].arguments;
      assert.deepEqual((args[0] as { reports: unknown }).reports, { $elemMatch: { _id: id, status: 'pending' } });
      const entry = (args[1] as { $push: { 'reports.$.history': { at: Date } } }).$push['reports.$.history'];
      assert.ok(entry.at instanceof Date);
      assert.deepEqual(entry, { actor, action, previousStatus: 'pending',
        status: action === 'review' ? 'reviewed' : 'resolved', reason: 'Checked', at: entry.at });
    });
  }

  it('archives on hide and restores the exact previous availability', async () => {
    const headers = login();
    const hold = { report: id, status: 'rented', isAvailable: false };
    let hidden = false;
    mock.method(Property, 'findOne', () => ({
      select: async () => hidden ? { status: 'archived', reportHold: hold } :
        { status: 'rented', availability: { isAvailable: false } },
    }));
    const save = mock.method(Property, 'updateOne', async () => ({ matchedCount: 1 }));
    assert.equal((await act(headers, 'hide')).status, 200);
    hidden = true;
    assert.equal((await act(headers, 'restore', '', 'reviewed')).status, 200);
    const writes = save.mock.calls.map(call => {
      const args: readonly unknown[] = call.arguments;
      return args[1] as { $set: unknown; $unset?: unknown };
    });
    assert.deepEqual(writes[0].$set, { 'reports.$.status': 'reviewed', reportHold: hold, status: 'archived', 'availability.isAvailable': false });
    assert.deepEqual(writes[1].$set, { 'reports.$.status': 'reviewed', status: 'rented', 'availability.isAvailable': false });
    assert.deepEqual(writes[1].$unset, { reportHold: 1 });
  });

  it('blocks unrelated archives, duplicate decisions and stale reports', async () => {
    const headers = login();
    mock.method(Property, 'findOne', () => ({ select: async () => ({ status: 'archived' }) }));
    mock.method(Property, 'updateOne', async () => ({ matchedCount: 0 }));
    assert.equal((await act(headers, 'restore')).status, 409);
    assert.equal((await act(headers, 'hide')).status, 409);
    assert.equal((await act(headers, 'resolve')).status, 409);
  });
});
