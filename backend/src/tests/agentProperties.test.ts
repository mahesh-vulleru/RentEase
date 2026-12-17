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

describe('GET /api/v1/agent/properties', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/agent/properties`);
      assert.equal(res.status, 401);
    } finally {
      server.close();
    }
  });

  it('rejects non-agent users with 403', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({
        id: 'owner-1',
        role: 'owner',
        email: 'owner@example.com',
        name: 'Owner User',
        isActive: true,
      }),
    }));

    const token = jwt.sign({ id: 'owner-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/agent/properties`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 403);
    } finally {
      server.close();
    }
  });

  it('enforces agent isolation, filters, pagination, and empty state', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({
        id: 'agent-1',
        role: 'agent',
        email: 'agent1@example.com',
        name: 'Agent One',
        isActive: true,
      }),
    }));

    let capturedFilter: Record<string, unknown> = {};
    mock.method(Property, 'find', (filter: Record<string, unknown>) => {
      capturedFilter = filter;
      return mockQuery([]);
    });
    mock.method(Property, 'countDocuments', async () => 0);

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(
        `${baseUrl}/api/v1/agent/properties?page=2&limit=5&status=available&search=Loft&agentId=other-agent`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        properties: unknown[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };

      assert.equal(capturedFilter.agent, 'agent-1');
      assert.equal(capturedFilter.status, 'available');
      assert.ok(Array.isArray(capturedFilter.$or));
      assert.deepEqual(body.properties, []);
      assert.deepEqual(body.pagination, { page: 2, limit: 5, total: 0, totalPages: 1 });
    } finally {
      server.close();
    }
  });
});
