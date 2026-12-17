import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';
import { Visit } from '../models/Visit.js';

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
    populate: () => chain,
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    lean: async () => result,
  };
  return chain;
}

describe('Agent Visits API (/api/v1/agent/visits)', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rejects unauthenticated and non-agent requests', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const unauth = await fetch(`${baseUrl}/api/v1/agent/visits`);
      assert.equal(unauth.status, 401);

      mock.method(User, 'findById', () => ({
        select: async () => ({ id: 'tenant-1', role: 'tenant', email: 't@e.com', name: 'T', isActive: true }),
      }));
      const token = jwt.sign({ id: 'tenant-1' }, env.jwtSecret);
      const forbidden = await fetch(`${baseUrl}/api/v1/agent/visits`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);
    } finally {
      server.close();
    }
  });

  it('lists visits with pagination and empty state', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'agent-1', role: 'agent', email: 'a@e.com', name: 'Agent', isActive: true }),
    }));
    mock.method(Visit, 'find', () => mockQuery([]));
    mock.method(Visit, 'countDocuments', async () => 0);

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/agent/visits?page=1&limit=10`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { visits: unknown[]; pagination: { total: number } };
      assert.deepEqual(body.visits, []);
      assert.equal(body.pagination.total, 0);
    } finally {
      server.close();
    }
  });

  it('validates time slot, property assignment, and prevents confirmed conflicts', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'agent-1', role: 'agent', email: 'a@e.com', name: 'Agent', isActive: true }),
    }));

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const badSlot = await fetch(`${baseUrl}/api/v1/agent/visits`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property: 'prop-1',
          tenantName: 'Sam',
          tenantEmail: 'sam@example.com',
          visitDate: '2026-12-20',
          timeSlot: '99:99 PM',
        }),
      });
      assert.equal(badSlot.status, 400);

      mock.method(Property, 'findOne', () => ({ lean: async () => null }));
      const unassigned = await fetch(`${baseUrl}/api/v1/agent/visits`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property: 'prop-other',
          tenantName: 'Sam',
          tenantEmail: 'sam@example.com',
          visitDate: '2026-12-20',
          timeSlot: '09:00 AM',
        }),
      });
      assert.equal(unassigned.status, 403);

      mock.method(Property, 'findOne', () => ({ lean: async () => ({ _id: 'prop-1', agent: 'agent-1' }) }));
      mock.method(Visit, 'findOne', () => ({ lean: async () => ({ _id: 'existing-visit' }) }));
      const conflict = await fetch(`${baseUrl}/api/v1/agent/visits`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property: 'prop-1',
          tenantName: 'Sam',
          tenantEmail: 'sam@example.com',
          visitDate: '2026-12-20',
          timeSlot: '09:00 AM',
          status: 'Confirmed',
        }),
      });
      assert.equal(conflict.status, 409);
    } finally {
      server.close();
    }
  });
});
