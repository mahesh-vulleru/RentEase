import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';
import { Agreement } from '../models/Agreement.js';

function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

describe('Agent Agreements API (/api/v1/agent/agreements)', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rejects unauthenticated and non-agent requests', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const unauth = await fetch(`${baseUrl}/api/v1/agent/agreements`);
      assert.equal(unauth.status, 401);

      mock.method(User, 'findById', () => ({
        select: async () => ({ id: 'tenant-1', role: 'tenant', email: 't@e.com', name: 'T', isActive: true }),
      }));
      const token = jwt.sign({ id: 'tenant-1' }, env.jwtSecret);
      const forbidden = await fetch(`${baseUrl}/api/v1/agent/agreements`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);
    } finally {
      server.close();
    }
  });

  it('validates dates, rent, property assignment, and creates agreement', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'agent-1', role: 'agent', email: 'a@e.com', name: 'Agent', isActive: true }),
    }));

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const badDates = await fetch(`${baseUrl}/api/v1/agent/agreements`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property: 'prop-1',
          tenantName: 'Sam',
          tenantEmail: 'sam@example.com',
          monthlyRent: 2500,
          securityDeposit: 2500,
          startDate: '2026-12-20',
          endDate: '2026-12-10',
        }),
      });
      assert.equal(badDates.status, 400);

      mock.method(Property, 'findOne', () => ({ lean: async () => null }));
      const unassigned = await fetch(`${baseUrl}/api/v1/agent/agreements`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property: 'prop-other',
          tenantName: 'Sam',
          tenantEmail: 'sam@example.com',
          monthlyRent: 2500,
          securityDeposit: 2500,
          startDate: '2026-12-20',
          endDate: '2027-12-20',
        }),
      });
      assert.equal(unassigned.status, 403);

      mock.method(Property, 'findOne', () => ({ lean: async () => ({ _id: 'prop-1', agent: 'agent-1' }) }));
      mock.method(Agreement, 'create', async (doc: Record<string, unknown>) => ({ _id: 'ag-1', ...doc }));
      const created = await fetch(`${baseUrl}/api/v1/agent/agreements`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property: 'prop-1',
          tenantName: 'Sam',
          tenantEmail: 'sam@example.com',
          monthlyRent: 2500,
          securityDeposit: 2500,
          startDate: '2026-12-20',
          endDate: '2027-12-20',
          status: 'Draft',
        }),
      });
      assert.equal(created.status, 201);
    } finally {
      server.close();
    }
  });

  it('enforces permitted status transitions on PATCH /agreements/:id', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'agent-1', role: 'agent', email: 'a@e.com', name: 'Agent', isActive: true }),
    }));

    const mockDoc = {
      _id: 'ag-1',
      agent: 'agent-1',
      status: 'Terminated' as const,
      monthlyRent: 2500,
      securityDeposit: 2500,
      save: async () => {},
    };
    mock.method(Agreement, 'findOne', async () => mockDoc);

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const invalidTransition = await fetch(`${baseUrl}/api/v1/agent/agreements/ag-1`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Active' }),
      });
      assert.equal(invalidTransition.status, 400);
    } finally {
      server.close();
    }
  });
});
