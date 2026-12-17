import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';

function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function mockQuery<T>(result: T) {
  const chain = {
    select: () => chain,
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    lean: async () => result,
  };
  return chain;
}

describe('GET /api/v1/owner/properties (Search & Isolation)', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rejects unauthenticated and non-owner requests', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const unauth = await fetch(`${baseUrl}/api/v1/owner/properties`);
      assert.equal(unauth.status, 401);

      mock.method(User, 'findById', () => ({
        select: async () => ({ id: 'agent-1', role: 'agent', email: 'a@e.com', name: 'Agent', isActive: true }),
      }));
      const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
      const forbidden = await fetch(`${baseUrl}/api/v1/owner/properties`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);
    } finally {
      server.close();
    }
  });

  it('applies case-insensitive title/location search, owner isolation, and pagination', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'owner-1', role: 'owner', email: 'o@e.com', name: 'Owner', isActive: true }),
    }));

    let capturedFilter: Record<string, unknown> = {};
    mock.method(Property, 'find', (filter: Record<string, unknown>) => {
      capturedFilter = filter;
      return mockQuery([{ _id: 'p1', title: 'Austin Loft', address: { city: 'Austin', state: 'TX' } }]);
    });
    mock.method(Property, 'countDocuments', async () => 1);

    const token = jwt.sign({ id: 'owner-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(
        `${baseUrl}/api/v1/owner/properties?search=Austin&page=2&limit=5&status=available`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      assert.equal(res.status, 200);
      assert.equal(capturedFilter.owner, 'owner-1');
      assert.equal(capturedFilter.status, 'available');
      assert.ok(Array.isArray(capturedFilter.$or));

      const body = (await res.json()) as {
        properties: Array<{ title: string }>;
        pagination: { page: number; limit: number; total: number };
      };
      assert.equal(body.properties.length, 1);
      assert.equal(body.pagination.page, 2);
      assert.equal(body.pagination.limit, 5);
    } finally {
      server.close();
    }
  });

  it('returns empty results when no properties match search', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'owner-1', role: 'owner', email: 'o@e.com', name: 'Owner', isActive: true }),
    }));
    mock.method(Property, 'find', () => mockQuery([]));
    mock.method(Property, 'countDocuments', async () => 0);

    const token = jwt.sign({ id: 'owner-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/owner/properties?search=Nonexistent`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { properties: unknown[]; pagination: { total: number } };
      assert.deepEqual(body.properties, []);
      assert.equal(body.pagination.total, 0);
    } finally {
      server.close();
    }
  });
});
