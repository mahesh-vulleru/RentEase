import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { TenantMessage } from '../models/TenantMessage.js';
import { User } from '../models/User.js';
import tenantRoutes from '../routes/tenantRoutes.js';

function startTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/tenant', tenantRoutes);
  const server = http.createServer(app);
  return new Promise<{ server: http.Server; baseUrl: string }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

describe('Tenant support messages endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origMsgFind = TenantMessage.find.bind(TenantMessage);
  const origMsgCreate = TenantMessage.create.bind(TenantMessage);

  afterEach(() => {
    User.findById = origUserFindById;
    TenantMessage.find = origMsgFind;
    TenantMessage.create = origMsgCreate;
  });

  it('validates, creates, and lists tenant messages scoped to tenant', async () => {
    User.findById = (() => ({
      select: async () => ({
        id: '507f1f77bcf86cd799439011',
        role: 'tenant',
        email: 't@example.com',
        name: 'Alex',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;

    const token = jwt.sign({ id: '507f1f77bcf86cd799439011' }, env.jwtSecret, { expiresIn: '1h' });

    TenantMessage.create = (async (doc: Record<string, unknown>) => ({
      _id: 'msg-1',
      ...doc,
    })) as unknown as typeof TenantMessage.create;

    TenantMessage.find = (() => ({
      sort: () => ({
        limit: () => ({
          lean: async () => [{ _id: 'msg-1', subject: 'Parking Pass', status: 'sent' }],
        }),
      }),
    })) as unknown as typeof TenantMessage.find;

    const { server, baseUrl } = await startTestServer();
    try {
      const badRes = await fetch(`${baseUrl}/api/tenant/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ subject: 'Hi', category: 'general', message: 'yo' }),
      });
      assert.equal(badRes.status, 400);

      const okRes = await fetch(`${baseUrl}/api/tenant/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          subject: 'Parking Pass',
          category: 'lease',
          message: 'Could I get a second garage pass?',
        }),
      });
      assert.equal(okRes.status, 201);

      const listRes = await fetch(`${baseUrl}/api/tenant/messages`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as { messages: unknown[] };
      assert.equal(listBody.messages.length, 1);
    } finally {
      server.close();
    }
  });
});
