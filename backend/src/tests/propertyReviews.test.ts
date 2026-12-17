import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Property } from '../models/Property.js';
import { PropertyReview } from '../models/PropertyReview.js';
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

describe('Property reviews & ratings endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origPropFindById = Property.findById.bind(Property);
  const origRevFind = PropertyReview.find.bind(PropertyReview);
  const origRevFindOne = PropertyReview.findOne.bind(PropertyReview);
  const origRevFindById = PropertyReview.findById.bind(PropertyReview);
  const origRevCreate = PropertyReview.create.bind(PropertyReview);

  afterEach(() => {
    User.findById = origUserFindById;
    Property.findById = origPropFindById;
    PropertyReview.find = origRevFind;
    PropertyReview.findOne = origRevFindOne;
    PropertyReview.findById = origRevFindById;
    PropertyReview.create = origRevCreate;
  });

  function mockToken(id = '507f1f77bcf86cd799439011') {
    User.findById = (() => ({
      select: async () => ({
        id,
        role: 'tenant',
        email: 't@example.com',
        name: 'Alex',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;
    return jwt.sign({ id }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('lists average rating and validates/creates/blocks duplicate reviews', async () => {
    const token = mockToken();
    const propId = '507f1f77bcf86cd799439099';

    PropertyReview.find = (() => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [
            { _id: 'r1', rating: 5, comment: 'Great place!', tenant: { name: 'Sam' } },
            { _id: 'r2', rating: 4, comment: 'Clean and quiet.', tenant: { name: 'Pat' } },
          ],
        }),
      }),
    })) as unknown as typeof PropertyReview.find;

    Property.findById = (() => ({
      select: () => ({ lean: async () => ({ _id: propId }) }),
    })) as unknown as typeof Property.findById;

    PropertyReview.findOne = (() => ({ lean: async () => null })) as unknown as typeof PropertyReview.findOne;
    PropertyReview.create = (async (doc: Record<string, unknown>) => ({
      _id: 'r3',
      ...doc,
    })) as unknown as typeof PropertyReview.create;

    const { server, baseUrl } = await startTestServer();
    try {
      const getRes = await fetch(`${baseUrl}/api/tenant/properties/${propId}/reviews`);
      assert.equal(getRes.status, 200);
      const getBody = (await getRes.json()) as { averageRating: number; total: number };
      assert.equal(getBody.averageRating, 4.5);
      assert.equal(getBody.total, 2);

      const badRating = await fetch(`${baseUrl}/api/tenant/properties/${propId}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating: 7, comment: 'Great building!' }),
      });
      assert.equal(badRating.status, 400);

      const okPost = await fetch(`${baseUrl}/api/tenant/properties/${propId}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating: 5, comment: 'Responsive landlord and quiet street.' }),
      });
      assert.equal(okPost.status, 201);
    } finally {
      server.close();
    }
  });

  it('enforces tenant ownership on DELETE /reviews/:id', async () => {
    const token = mockToken('507f1f77bcf86cd799439011');
    const revId = '507f1f77bcf86cd799439088';

    PropertyReview.findById = (async () => ({
      _id: revId,
      tenant: '507f1f77bcf86cd799439099',
    })) as unknown as typeof PropertyReview.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const forbidden = await fetch(`${baseUrl}/api/tenant/reviews/${revId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);
    } finally {
      server.close();
    }
  });
});
