import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Lease } from '../models/Lease.js';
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

describe('Tenant local services & utility contacts endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origUserUpdateOne = User.updateOne.bind(User);
  const origLeaseFindOne = Lease.findOne.bind(Lease);

  afterEach(() => {
    User.findById = origUserFindById;
    User.updateOne = origUserUpdateOne;
    Lease.findOne = origLeaseFindOne;
  });

  function mockToken() {
    return jwt.sign({ id: '507f1f77bcf86cd799439011' }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('returns city-tailored utilities and validates/saves custom contacts', async () => {
    const token = mockToken();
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
        return { lean: async () => ({ localContacts: [{ _id: 'c1', label: 'Fiber ISP', category: 'Internet', phone: '555-0199' }] }) };
      },
    })) as unknown as typeof User.findById;

    Lease.findOne = (() => ({
      populate: () => ({
        lean: async () => ({ property: { address: { city: 'Austin' } } }),
      }),
    })) as unknown as typeof Lease.findOne;

    User.updateOne = (async () => ({ modifiedCount: 1 })) as unknown as typeof User.updateOne;

    const { server, baseUrl } = await startTestServer();
    try {
      const getRes = await fetch(`${baseUrl}/api/tenant/local-services`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(getRes.status, 200);
      const body = (await getRes.json()) as { city: string; utilities: unknown[]; customContacts: unknown[] };
      assert.equal(body.city, 'Austin');
      assert.equal(body.utilities.length, 5);
      assert.equal(body.customContacts.length, 1);

      const badPost = await fetch(`${baseUrl}/api/tenant/local-services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ label: 'A', phone: 'bad!' }),
      });
      assert.equal(badPost.status, 400);

      const okPost = await fetch(`${baseUrl}/api/tenant/local-services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ label: 'Locksmith 24/7', category: 'Service', phone: '+1 555 0144' }),
      });
      assert.equal(okPost.status, 201);
    } finally {
      server.close();
    }
  });
});
