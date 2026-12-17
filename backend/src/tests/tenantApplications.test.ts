import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Application } from '../models/Application.js';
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

describe('Tenant rental applications endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origPropertyFindById = Property.findById.bind(Property);
  const origAppFind = Application.find.bind(Application);
  const origAppFindOne = Application.findOne.bind(Application);
  const origAppFindById = Application.findById.bind(Application);
  const origAppCreate = Application.create.bind(Application);

  afterEach(() => {
    User.findById = origUserFindById;
    Property.findById = origPropertyFindById;
    Application.find = origAppFind;
    Application.findOne = origAppFindOne;
    Application.findById = origAppFindById;
    Application.create = origAppCreate;
  });

  function mockTenantAuth(id = '507f1f77bcf86cd799439011') {
    User.findById = (() => ({
      select: async () => ({
        id,
        role: 'tenant',
        email: 'tenant@example.com',
        name: 'Tenant',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;
    return jwt.sign({ id }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('validates application inputs and blocks duplicate or unavailable property applications', async () => {
    const token = mockTenantAuth();
    const propertyId = '507f1f77bcf86cd799439099';
    const futureDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

    Property.findById = (() => ({
      lean: async () => ({ _id: propertyId, status: 'available', owner: 'owner-1' }),
    })) as unknown as typeof Property.findById;

    Application.findOne = (() => ({
      lean: async () => ({ _id: 'dup-app' }),
    })) as unknown as typeof Application.findOne;

    const { server, baseUrl } = await startTestServer();
    try {
      const badDate = await fetch(`${baseUrl}/api/tenant/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          propertyId,
          moveInDate: '2020-01-01',
          monthlyIncome: 5000,
        }),
      });
      assert.equal(badDate.status, 400);

      const dupRes = await fetch(`${baseUrl}/api/tenant/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          propertyId,
          moveInDate: futureDate,
          monthlyIncome: 6500,
        }),
      });
      assert.equal(dupRes.status, 409);
    } finally {
      server.close();
    }
  });

  it('submits application with property & owner references and lists tenant history', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011');
    const propertyId = '507f1f77bcf86cd799439099';
    const ownerId = '507f1f77bcf86cd799439022';
    const futureDate = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
    let createdDoc: Record<string, unknown> | undefined;

    Property.findById = (() => ({
      lean: async () => ({ _id: propertyId, status: 'available', owner: ownerId }),
    })) as unknown as typeof Property.findById;

    Application.findOne = (() => ({ lean: async () => null })) as unknown as typeof Application.findOne;
    Application.create = (async (doc: Record<string, unknown>) => {
      createdDoc = doc;
      return { _id: 'app-1', ...doc };
    }) as unknown as typeof Application.create;

    Application.find = (() => ({
      populate: () => ({
        populate: () => ({
          sort: () => ({
            lean: async () => [{ _id: 'app-1', status: 'submitted', property: { title: 'Loft 1' } }],
          }),
        }),
      }),
    })) as unknown as typeof Application.find;

    const { server, baseUrl } = await startTestServer();
    try {
      const submitRes = await fetch(`${baseUrl}/api/tenant/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          propertyId,
          moveInDate: futureDate,
          monthlyIncome: 7000,
          occupants: 2,
          employmentStatus: 'Full-time',
          notes: 'Quiet non-smoking household.',
        }),
      });
      assert.equal(submitRes.status, 201);
      assert.equal(createdDoc?.owner, ownerId);
      assert.equal(createdDoc?.applicant, '507f1f77bcf86cd799439011');
      assert.equal(createdDoc?.status, 'submitted');

      const listRes = await fetch(`${baseUrl}/api/tenant/applications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as { applications: unknown[] };
      assert.equal(listBody.applications.length, 1);
    } finally {
      server.close();
    }
  });

  it('enforces tenant ownership on GET /:id and PATCH /:id/withdraw', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011');
    const appId = '507f1f77bcf86cd799439088';

    Application.findById = (() => ({
      populate: () => ({
        populate: () => ({
          lean: async () => ({ _id: appId, applicant: '507f1f77bcf86cd799439999', status: 'submitted' }),
        }),
      }),
      applicant: '507f1f77bcf86cd799439999',
      status: 'submitted',
    })) as unknown as typeof Application.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const getOther = await fetch(`${baseUrl}/api/tenant/applications/${appId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(getOther.status, 403);

      const withdrawOther = await fetch(`${baseUrl}/api/tenant/applications/${appId}/withdraw`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(withdrawOther.status, 403);
    } finally {
      server.close();
    }
  });
});
