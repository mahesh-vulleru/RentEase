import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';
import { Application } from '../models/Application.js';
import { Lease } from '../models/Lease.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';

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
    populate: () => chain,
    sort: () => chain,
    limit: () => chain,
    lean: async () => result,
  };
  return chain;
}

describe('GET /api/v1/agent/dashboard', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/agent/dashboard`);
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
        name: 'Tenant User',
        isActive: true,
      }),
    }));

    const token = jwt.sign({ id: 'tenant-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/agent/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 403);
    } finally {
      server.close();
    }
  });

  it('returns isolated empty dashboard state for an agent with no records', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({
        id: 'agent-1',
        role: 'agent',
        email: 'agent1@example.com',
        name: 'Agent One',
        isActive: true,
      }),
    }));

    let capturedPropertyFilter: unknown;
    mock.method(Property, 'find', (filter: unknown) => {
      capturedPropertyFilter = filter;
      return mockQuery([]);
    });
    mock.method(Property, 'countDocuments', async () => 0);
    mock.method(Application, 'countDocuments', async () => 0);
    mock.method(Application, 'find', () => mockQuery([]));
    mock.method(Lease, 'find', () => mockQuery([]));
    mock.method(MaintenanceRequest, 'find', () => mockQuery([]));

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/agent/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        agent: { id: string; name: string };
        summary: {
          assignedPropertyCount: number;
          activeLeadCount: number;
          upcomingVisitCount: number;
          pendingEnquiryCount: number;
        };
        assignedProperties: unknown[];
        upcomingVisits: unknown[];
        recentActivity: unknown[];
        recentClientInteractions: unknown[];
      };

      assert.deepEqual(capturedPropertyFilter, { agent: 'agent-1' });
      assert.equal(body.agent.name, 'Agent One');
      assert.deepEqual(body.summary, {
        assignedPropertyCount: 0,
        activeLeadCount: 0,
        upcomingVisitCount: 0,
        pendingEnquiryCount: 0,
      });
      assert.equal(body.assignedProperties.length, 0);
      assert.equal(body.upcomingVisits.length, 0);
      assert.equal(body.recentActivity.length, 0);
      assert.equal(body.recentClientInteractions.length, 0);
    } finally {
      server.close();
    }
  });
});
