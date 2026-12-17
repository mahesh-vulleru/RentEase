import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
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

describe('Tenant recently viewed history endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origUserUpdateOne = User.updateOne.bind(User);
  const origPropFindById = Property.findById.bind(Property);

  afterEach(() => {
    User.findById = origUserFindById;
    User.updateOne = origUserUpdateOne;
    Property.findById = origPropFindById;
  });

  function mockToken() {
    return jwt.sign({ id: '507f1f77bcf86cd799439011' }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('records, lists, and clears recently viewed properties', async () => {
    const token = mockToken();
    const propId = '507f1f77bcf86cd799439099';
    let updateCalls = 0;

    User.findById = (() => ({
      select: (fields: string) => {
        if (fields === '-password') {
          return Promise.resolve({
            id: '507f1f77bcf86cd799439011',
            role: 'tenant',
            email: 't@example.com',
            name: 'Alex',
            isActive: true,
          });
        }
        return {
          populate: () => ({
            lean: async () => ({
              recentlyViewed: [{ property: { _id: propId, title: 'Loft 1' }, viewedAt: new Date() }],
            }),
          }),
        };
      },
    })) as unknown as typeof User.findById;

    Property.findById = (() => ({
      select: () => ({
        lean: async () => ({ _id: propId }),
      }),
    })) as unknown as typeof Property.findById;

    User.updateOne = (async () => {
      updateCalls += 1;
      return { modifiedCount: 1 };
    }) as unknown as typeof User.updateOne;

    const { server, baseUrl } = await startTestServer();
    try {
      const badPost = await fetch(`${baseUrl}/api/tenant/recently-viewed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ propertyId: 'bad' }),
      });
      assert.equal(badPost.status, 400);

      const okPost = await fetch(`${baseUrl}/api/tenant/recently-viewed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ propertyId: propId }),
      });
      assert.equal(okPost.status, 201);
      assert.equal(updateCalls, 2);

      const listRes = await fetch(`${baseUrl}/api/tenant/recently-viewed`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as { recentlyViewed: unknown[] };
      assert.equal(listBody.recentlyViewed.length, 1);

      const clearRes = await fetch(`${baseUrl}/api/tenant/recently-viewed`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(clearRes.status, 200);
    } finally {
      server.close();
    }
  });
});
