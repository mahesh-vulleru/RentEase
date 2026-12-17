import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Visit } from '../models/Visit.js';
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

describe('POST /api/tenant/visits/:id/feedback', () => {
  const origUserFindById = User.findById.bind(User);
  const origVisitFindById = Visit.findById.bind(Visit);

  afterEach(() => {
    User.findById = origUserFindById;
    Visit.findById = origVisitFindById;
  });

  function mockToken(id = '507f1f77bcf86cd799439011', email = 'tenant@example.com') {
    User.findById = (() => ({
      select: async () => ({ id, role: 'tenant', email, name: 'Alex', isActive: true }),
    })) as unknown as typeof User.findById;
    return jwt.sign({ id }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('enforces ownership, completed status, rating bounds, and duplicate guard', async () => {
    const token = mockToken();
    const visitId = '507f1f77bcf86cd799439066';
    const mockVisit = {
      _id: visitId,
      tenantEmail: 'other@example.com',
      status: 'Pending',
      feedback: undefined as { rating: number; comment?: string; submittedAt: Date } | undefined,
      save: async () => undefined,
    };

    Visit.findById = (async () => mockVisit) as unknown as typeof Visit.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const badRating = await fetch(`${baseUrl}/api/tenant/visits/${visitId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating: 6 }),
      });
      assert.equal(badRating.status, 400);

      const forbidden = await fetch(`${baseUrl}/api/tenant/visits/${visitId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating: 5 }),
      });
      assert.equal(forbidden.status, 403);

      mockVisit.tenantEmail = 'tenant@example.com';
      const notDone = await fetch(`${baseUrl}/api/tenant/visits/${visitId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating: 5 }),
      });
      assert.equal(notDone.status, 400);

      mockVisit.status = 'Completed';
      const ok = await fetch(`${baseUrl}/api/tenant/visits/${visitId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating: 5, comment: 'Very punctual tour!' }),
      });
      assert.equal(ok.status, 200);
      assert.equal(mockVisit.feedback?.rating, 5);

      const dup = await fetch(`${baseUrl}/api/tenant/visits/${visitId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating: 4 }),
      });
      assert.equal(dup.status, 409);
    } finally {
      server.close();
    }
  });
});
