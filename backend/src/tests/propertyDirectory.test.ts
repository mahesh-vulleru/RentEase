import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, afterEach, before, describe, it, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { Property } from '../models/Property.js';
import { User } from '../models/User.js';

describe('Admin property directory', () => {
  let server: ReturnType<typeof app.listen>;
  let url: string;
  before(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    url = 'http://127.0.0.1:' + address.port + '/api/admin/properties/directory';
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

  it('requires authentication', async () => {
    assert.equal((await fetch(url)).status, 401);
  });
  for (const role of ['owner', 'agent', 'tenant']) {
    it('rejects a ' + role + ' despite an admin token claim', async () => {
      assert.equal((await fetch(url, login(role))).status, 403);
    });
  }

  it('rejects unsupported filters, repeated inputs and invalid pagination', async () => {
    const options = login();
    const aggregate = mock.method(Property, 'aggregate', async () => []);
    for (const query of ['type=other', 'verification=available', 'availability=other', 'sort=constructor',
      'search=a&search=b', 'search=' + 'a'.repeat(101), 'page=1.1', 'page=0', 'limit=51', 'limit=-1']) {
      assert.equal((await fetch(url + '?' + query, options)).status, 400, query);
    }
    assert.equal(aggregate.mock.callCount(), 0);
  });

  it('combines literal owner, location and title search with all filters and rent sorting', async () => {
    const counts = { total: 30, available: 15, occupied: 10, pending: 2 };
    const aggregate = mock.method(Property, 'aggregate', async () => [{
      counts: [counts], matches: [{ total: 7 }], properties: [{ title: 'A.B' }],
    }]);
    const response = await fetch(url + '?type=house&availability=occupied&verification=approved' +
      '&sort=rent_asc&search=A.B&page=2&limit=5', login());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { counts, properties: [{ title: 'A.B' }], total: 7, totalPages: 2 });
    const args: readonly unknown[] = aggregate.mock.calls[0].arguments;
    const [normalize, { $facet }] = args[0] as [
      { $set: { monthlyRent: unknown } },
      { $facet: { matches: unknown[]; properties: unknown[] } },
    ];
    assert.deepEqual(normalize.$set.monthlyRent, { $ifNull: ['$monthlyRent', '$price'] });
    assert.deepEqual($facet.properties[0], { $match: { type: 'house', availabilityLabel: 'occupied', verification: 'approved' } });
    assert.deepEqual($facet.properties[3], { $match: { $or: [
      'title', 'owner.name', 'owner.email', 'address.street', 'address.city', 'address.state', 'address.zipCode', 'address.country',
    ].map(key => ({ [key]: /A\.B/i })) } });
    assert.deepEqual($facet.matches.slice(0, -1), $facet.properties.slice(0, 4));
    assert.deepEqual($facet.properties.slice(4, 7), [
      { $sort: { monthlyRent: 1, _id: 1 } }, { $skip: 5 }, { $limit: 5 },
    ]);
  });

  it('uses stable date and rent ordering and returns zero counts on an empty database', async () => {
    const options = login();
    const aggregate = mock.method(Property, 'aggregate', async () => [{ counts: [], matches: [], properties: [] }]);
    for (const [sort, expected] of Object.entries({
      newest: { createdAt: -1, _id: -1 }, oldest: { createdAt: 1, _id: 1 }, rent_desc: { monthlyRent: -1, _id: -1 },
    })) {
      const response = await fetch(url + '?sort=' + sort, options);
      assert.deepEqual(await response.json(), {
        counts: { total: 0, available: 0, occupied: 0, pending: 0 }, properties: [], total: 0, totalPages: 0,
      });
      const args: readonly unknown[] = aggregate.mock.calls[aggregate.mock.callCount() - 1].arguments;
      const pipeline = args[0] as { $facet: { properties: unknown[] } }[];
      assert.deepEqual(pipeline[1].$facet.properties[1], { $sort: expected });
    }
  });

  it('does not expose database errors', async () => {
    mock.method(Property, 'aggregate', async () => { throw new Error('private database details'); });
    const response = await fetch(url, login());
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /private database details/);
  });
});
