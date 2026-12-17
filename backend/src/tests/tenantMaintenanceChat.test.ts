import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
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

describe('POST /api/tenant/maintenance/:id/comments', () => {
  const origUserFindById = User.findById.bind(User);
  const origMaintFindById = MaintenanceRequest.findById.bind(MaintenanceRequest);

  afterEach(() => {
    User.findById = origUserFindById;
    MaintenanceRequest.findById = origMaintFindById;
  });

  function mockToken(id = '507f1f77bcf86cd799439011') {
    User.findById = (() => ({
      select: async () => ({ id, role: 'tenant', email: 't@example.com', name: 'Alex', isActive: true }),
    })) as unknown as typeof User.findById;
    return jwt.sign({ id }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('validates message, enforces ownership, and appends comment', async () => {
    const token = mockToken('507f1f77bcf86cd799439011');
    const reqId = '507f1f77bcf86cd799439044';

    const mockReq = {
      _id: reqId,
      tenant: '507f1f77bcf86cd799439099',
      comments: [] as { authorName: string; message: string }[],
      save: async () => undefined,
    };
    MaintenanceRequest.findById = (async () => mockReq) as unknown as typeof MaintenanceRequest.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const badMsg = await fetch(`${baseUrl}/api/tenant/maintenance/${reqId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: 'x' }),
      });
      assert.equal(badMsg.status, 400);

      const forbidden = await fetch(`${baseUrl}/api/tenant/maintenance/${reqId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: 'Any update on the plumber?' }),
      });
      assert.equal(forbidden.status, 403);

      mockReq.tenant = '507f1f77bcf86cd799439011';
      const ok = await fetch(`${baseUrl}/api/tenant/maintenance/${reqId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: 'Any update on the plumber?' }),
      });
      assert.equal(ok.status, 201);
      assert.equal(mockReq.comments.length, 1);
      assert.equal(mockReq.comments[0].authorName, 'Alex');
    } finally {
      server.close();
    }
  });
});
