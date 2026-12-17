import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Property } from '../models/Property.js';
import { SavedProperty } from '../models/SavedProperty.js';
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

describe('Tenant saved properties endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origPropertyFindById = Property.findById.bind(Property);
  const origSavedFind = SavedProperty.find.bind(SavedProperty);
  const origSavedFindOne = SavedProperty.findOne.bind(SavedProperty);
  const origSavedCreate = SavedProperty.create.bind(SavedProperty);
  const origSavedDelete = SavedProperty.findOneAndDelete.bind(SavedProperty);

  afterEach(() => {
    User.findById = origUserFindById;
    Property.findById = origPropertyFindById;
    SavedProperty.find = origSavedFind;
    SavedProperty.findOne = origSavedFindOne;
    SavedProperty.create = origSavedCreate;
    SavedProperty.findOneAndDelete = origSavedDelete;
  });

  function mockTenantAuth() {
    User.findById = (() => ({
      select: async () => ({
        id: '507f1f77bcf86cd799439011',
        role: 'tenant',
        email: 'tenant@example.com',
        name: 'Tenant',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;
    return jwt.sign({ id: '507f1f77bcf86cd799439011' }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('rejects invalid propertyId and prevents duplicate saved records (409)', async () => {
    const token = mockTenantAuth();
    const validPropertyId = '507f1f77bcf86cd799439099';

    Property.findById = (() => ({
      lean: async () => ({ _id: validPropertyId, title: 'Loft 1' }),
    })) as unknown as typeof Property.findById;

    SavedProperty.findOne = (() => ({
      lean: async () => ({ _id: 'existing-save' }),
    })) as unknown as typeof SavedProperty.findOne;

    const { server, baseUrl } = await startTestServer();
    try {
      const badIdRes = await fetch(`${baseUrl}/api/tenant/saved-properties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ propertyId: 'not-an-object-id' }),
      });
      assert.equal(badIdRes.status, 400);

      const dupRes = await fetch(`${baseUrl}/api/tenant/saved-properties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ propertyId: validPropertyId }),
      });
      assert.equal(dupRes.status, 409);
    } finally {
      server.close();
    }
  });

  it('saves, lists, and deletes saved properties scoped to authenticated tenant', async () => {
    const token = mockTenantAuth();
    const validPropertyId = '507f1f77bcf86cd799439099';
    let deletedFilter: Record<string, unknown> | undefined;

    Property.findById = (() => ({
      lean: async () => ({ _id: validPropertyId, title: 'Loft 1', price: 2200 }),
    })) as unknown as typeof Property.findById;

    SavedProperty.findOne = (() => ({ lean: async () => null })) as unknown as typeof SavedProperty.findOne;
    SavedProperty.create = (async () => ({
      id: 'save-1',
      createdAt: new Date('2026-12-17T00:00:00.000Z'),
    })) as unknown as typeof SavedProperty.create;

    SavedProperty.find = (() => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [
            { _id: 'save-1', createdAt: new Date(), property: { _id: validPropertyId, title: 'Loft 1' } },
          ],
        }),
      }),
    })) as unknown as typeof SavedProperty.find;

    SavedProperty.findOneAndDelete = (async (filter: Record<string, unknown>) => {
      deletedFilter = filter;
      return { _id: 'save-1' };
    }) as unknown as typeof SavedProperty.findOneAndDelete;

    const { server, baseUrl } = await startTestServer();
    try {
      const saveRes = await fetch(`${baseUrl}/api/tenant/saved-properties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ propertyId: validPropertyId }),
      });
      assert.equal(saveRes.status, 201);

      const listRes = await fetch(`${baseUrl}/api/tenant/saved-properties`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as { savedProperties: unknown[] };
      assert.equal(listBody.savedProperties.length, 1);

      const delRes = await fetch(`${baseUrl}/api/tenant/saved-properties/${validPropertyId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(delRes.status, 200);
      assert.deepEqual(deletedFilter, {
        tenant: '507f1f77bcf86cd799439011',
        property: validPropertyId,
      });
    } finally {
      server.close();
    }
  });
});
