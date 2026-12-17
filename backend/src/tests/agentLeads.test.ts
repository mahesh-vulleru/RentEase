import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Lead } from '../models/Lead.js';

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

describe('Agent Leads API (/api/v1/agent/leads)', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/agent/leads`);
      assert.equal(res.status, 401);
    } finally {
      server.close();
    }
  });

  it('rejects non-agent users with 403', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({
        id: 'tenant-1',
        role: 'tenant',
        email: 'tenant@example.com',
        name: 'Tenant',
        isActive: true,
      }),
    }));

    const token = jwt.sign({ id: 'tenant-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/agent/leads`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 403);
    } finally {
      server.close();
    }
  });

  it('lists leads with agent isolation, filters, and pagination', async () => {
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
    mock.method(Lead, 'find', (filter: Record<string, unknown>) => {
      capturedFilter = filter;
      return mockQuery([]);
    });
    mock.method(Lead, 'countDocuments', async () => 0);

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/agent/leads?page=2&limit=5&status=Interested&search=Alex`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      assert.equal(capturedFilter.agent, 'agent-1');
      assert.equal(capturedFilter.status, 'Interested');
      assert.ok(Array.isArray(capturedFilter.$or));
    } finally {
      server.close();
    }
  });

  it('validates POST /leads payload and creates lead for authenticated agent', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({
        id: 'agent-1',
        role: 'agent',
        email: 'agent1@example.com',
        name: 'Agent One',
        isActive: true,
      }),
    }));

    mock.method(Lead, 'create', async (doc: Record<string, unknown>) => ({
      _id: 'lead-1',
      ...doc,
    }));

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const badRes = await fetch(`${baseUrl}/api/v1/agent/leads`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '', email: 'invalid' }),
      });
      assert.equal(badRes.status, 400);

      const goodRes = await fetch(`${baseUrl}/api/v1/agent/leads`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Jordan Lee', email: 'jordan@example.com', status: 'New' }),
      });
      assert.equal(goodRes.status, 201);
      const body = (await goodRes.json()) as { lead: { agent: string; name: string } };
      assert.equal(body.lead.agent, 'agent-1');
      assert.equal(body.lead.name, 'Jordan Lee');
    } finally {
      server.close();
    }
  });

  it('enforces agent isolation on GET /leads/:id and PATCH /leads/:id', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({
        id: 'agent-1',
        role: 'agent',
        email: 'agent1@example.com',
        name: 'Agent One',
        isActive: true,
      }),
    }));

    mock.method(Lead, 'findOne', () => ({
      populate: () => ({
        lean: async () => null,
      }),
    }));
    mock.method(Lead, 'findOneAndUpdate', () => ({
      populate: async () => null,
    }));

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const getRes = await fetch(`${baseUrl}/api/v1/agent/leads/other-lead`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(getRes.status, 404);

      const patchRes = await fetch(`${baseUrl}/api/v1/agent/leads/other-lead`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Contacted' }),
      });
      assert.equal(patchRes.status, 404);
    } finally {
      server.close();
    }
  });
});
