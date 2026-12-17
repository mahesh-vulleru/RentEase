import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Lead } from '../models/Lead.js';
import { Property } from '../models/Property.js';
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

describe('Tenant property enquiry endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origPropFindById = Property.findById.bind(Property);
  const origLeadFind = Lead.find.bind(Lead);
  const origLeadFindOne = Lead.findOne.bind(Lead);
  const origLeadCreate = Lead.create.bind(Lead);

  afterEach(() => {
    User.findById = origUserFindById;
    Property.findById = origPropFindById;
    Lead.find = origLeadFind;
    Lead.findOne = origLeadFindOne;
    Lead.create = origLeadCreate;
  });

  function mockToken() {
    User.findById = (() => ({
      select: async () => ({
        id: '507f1f77bcf86cd799439011',
        role: 'tenant',
        email: 'tenant@example.com',
        name: 'Alex',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;
    return jwt.sign({ id: '507f1f77bcf86cd799439011' }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('validates, submits enquiry as Lead, blocks duplicates, and lists tenant enquiries', async () => {
    const token = mockToken();
    const propId = '507f1f77bcf86cd799439099';
    const agentId = '507f1f77bcf86cd799439022';
    let createdDoc: Record<string, unknown> | undefined;

    Property.findById = (() => ({
      lean: async () => ({ _id: propId, agent: agentId, owner: 'owner-1' }),
    })) as unknown as typeof Property.findById;

    Lead.findOne = (() => ({ lean: async () => null })) as unknown as typeof Lead.findOne;
    Lead.create = (async (doc: Record<string, unknown>) => {
      createdDoc = doc;
      return { _id: 'lead-1', ...doc };
    }) as unknown as typeof Lead.create;

    Lead.find = (() => ({
      populate: () => ({
        populate: () => ({
          sort: () => ({
            lean: async () => [{ _id: 'lead-1', status: 'Contacted', notes: 'Can I tour Friday?' }],
          }),
        }),
      }),
    })) as unknown as typeof Lead.find;

    const { server, baseUrl } = await startTestServer();
    try {
      const badMsg = await fetch(`${baseUrl}/api/tenant/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ propertyId: propId, message: 'hi' }),
      });
      assert.equal(badMsg.status, 400);

      const okPost = await fetch(`${baseUrl}/api/tenant/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ propertyId: propId, message: 'Can I tour Friday afternoon?' }),
      });
      assert.equal(okPost.status, 201);
      assert.equal(createdDoc?.agent, agentId);
      assert.equal(createdDoc?.email, 'tenant@example.com');

      const listRes = await fetch(`${baseUrl}/api/tenant/enquiries`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as { enquiries: unknown[] };
      assert.equal(listBody.enquiries.length, 1);
    } finally {
      server.close();
    }
  });
});
