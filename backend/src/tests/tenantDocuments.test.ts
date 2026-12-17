import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { TenantDocument } from '../models/TenantDocument.js';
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

describe('Tenant documents vault endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origDocFind = TenantDocument.find.bind(TenantDocument);
  const origDocCreate = TenantDocument.create.bind(TenantDocument);
  const origDocDelete = TenantDocument.findOneAndDelete.bind(TenantDocument);

  afterEach(() => {
    User.findById = origUserFindById;
    TenantDocument.find = origDocFind;
    TenantDocument.create = origDocCreate;
    TenantDocument.findOneAndDelete = origDocDelete;
  });

  function mockToken() {
    User.findById = (() => ({
      select: async () => ({
        id: '507f1f77bcf86cd799439011',
        role: 'tenant',
        email: 't@example.com',
        name: 'Alex',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;
    return jwt.sign({ id: '507f1f77bcf86cd799439011' }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('validates and creates/lists/deletes tenant documents with isolation', async () => {
    const token = mockToken();
    const docId = '507f1f77bcf86cd799439033';
    let deletedFilter: Record<string, unknown> | undefined;

    TenantDocument.create = (async (doc: Record<string, unknown>) => ({
      _id: docId,
      ...doc,
    })) as unknown as typeof TenantDocument.create;

    TenantDocument.find = (() => ({
      sort: () => ({
        lean: async () => [{ _id: docId, title: 'Paystub Dec', category: 'income_proof' }],
      }),
    })) as unknown as typeof TenantDocument.find;

    TenantDocument.findOneAndDelete = (async (filter: Record<string, unknown>) => {
      deletedFilter = filter;
      return { _id: docId };
    }) as unknown as typeof TenantDocument.findOneAndDelete;

    const { server, baseUrl } = await startTestServer();
    try {
      const badUrl = await fetch(`${baseUrl}/api/tenant/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: 'ID', category: 'id_proof', fileUrl: 'javascript:alert(1)' }),
      });
      assert.equal(badUrl.status, 400);

      const created = await fetch(`${baseUrl}/api/tenant/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: 'Paystub Dec',
          category: 'income_proof',
          fileUrl: 'https://files.example.com/paystub.pdf',
        }),
      });
      assert.equal(created.status, 201);

      const listed = await fetch(`${baseUrl}/api/tenant/documents`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(listed.status, 200);
      const listBody = (await listed.json()) as { documents: unknown[] };
      assert.equal(listBody.documents.length, 1);

      const removed = await fetch(`${baseUrl}/api/tenant/documents/${docId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(removed.status, 200);
      assert.deepEqual(deletedFilter, { _id: docId, tenant: '507f1f77bcf86cd799439011' });
    } finally {
      server.close();
    }
  });
});
