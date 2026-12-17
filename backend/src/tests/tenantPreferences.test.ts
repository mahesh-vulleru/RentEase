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

describe('Tenant housing preferences & matched homes endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origUserUpdate = User.findByIdAndUpdate.bind(User);
  const origPropFind = Property.find.bind(Property);

  afterEach(() => {
    User.findById = origUserFindById;
    User.findByIdAndUpdate = origUserUpdate;
    Property.find = origPropFind;
  });

  function mockToken() {
    return jwt.sign({ id: '507f1f77bcf86cd799439011' }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('loads preferences and queries matching available properties', async () => {
    const token = mockToken();
    let capturedFilter: Record<string, unknown> | undefined;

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
          lean: async () => ({
            housingPreferences: { preferredCity: 'Austin', maxBudget: 3000, minBedrooms: 2, petFriendly: true },
          }),
        };
      },
    })) as unknown as typeof User.findById;

    Property.find = ((filter: Record<string, unknown>) => {
      capturedFilter = filter;
      const chain = {
        select: () => chain,
        sort: () => chain,
        limit: () => chain,
        lean: async () => [{ _id: 'p1', title: 'Austin Loft', price: 2500, bedrooms: 2 }],
      };
      return chain;
    }) as unknown as typeof Property.find;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/tenant/preferences`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { matches: unknown[]; housingPreferences: { preferredCity: string } };
      assert.equal(body.housingPreferences.preferredCity, 'Austin');
      assert.equal(body.matches.length, 1);
      assert.equal(capturedFilter?.status, 'available');
      assert.deepEqual(capturedFilter?.price, { $lte: 3000 });
    } finally {
      server.close();
    }
  });

  it('validates and persists housing preferences via PUT /preferences', async () => {
    const token = mockToken();
    User.findById = (() => ({
      select: async () => ({
        id: '507f1f77bcf86cd799439011',
        role: 'tenant',
        email: 't@example.com',
        name: 'Alex',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;

    User.findByIdAndUpdate = (() => ({
      select: () => ({
        lean: async () => ({
          housingPreferences: { preferredCity: 'Seattle', maxBudget: 3200, minBedrooms: 2, petFriendly: true },
        }),
      }),
    })) as unknown as typeof User.findByIdAndUpdate;

    const { server, baseUrl } = await startTestServer();
    try {
      const badRes = await fetch(`${baseUrl}/api/tenant/preferences`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ maxBudget: -500 }),
      });
      assert.equal(badRes.status, 400);

      const okRes = await fetch(`${baseUrl}/api/tenant/preferences`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ preferredCity: 'Seattle', maxBudget: 3200, minBedrooms: 2, petFriendly: true }),
      });
      assert.equal(okRes.status, 200);
    } finally {
      server.close();
    }
  });
});
