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

describe('POST /api/tenant/leases/:id/renewal-request', () => {
  const origUserFindById = User.findById.bind(User);
  const origLeaseFindById = Lease.findById.bind(Lease);

  afterEach(() => {
    User.findById = origUserFindById;
    Lease.findById = origLeaseFindById;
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

  it('rejects invalid action/terms and enforces tenant lease ownership', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011');
    const leaseId = '507f1f77bcf86cd799439088';

    Lease.findById = (async () => ({
      _id: leaseId,
      tenant: '507f1f77bcf86cd799439099',
      status: 'active',
      renewalStatus: 'none',
    })) as unknown as typeof Lease.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const badTerm = await fetch(`${baseUrl}/api/tenant/leases/${leaseId}/renewal-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'renew', termMonths: 5 }),
      });
      assert.equal(badTerm.status, 400);

      const forbidden = await fetch(`${baseUrl}/api/tenant/leases/${leaseId}/renewal-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'renew', termMonths: 12 }),
      });
      assert.equal(forbidden.status, 403);
    } finally {
      server.close();
    }
  });

  it('records renewal request and blocks duplicate pending requests (409)', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011');
    const leaseId = '507f1f77bcf86cd799439088';
    const mockLease = {
      _id: leaseId,
      tenant: '507f1f77bcf86cd799439011',
      status: 'active',
      renewalStatus: 'none',
      renewalTermMonths: undefined as number | undefined,
      renewalNote: undefined as string | undefined,
      renewalRequestedAt: undefined as Date | undefined,
      save: async () => undefined,
    };

    Lease.findById = (async () => mockLease) as unknown as typeof Lease.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const okRes = await fetch(`${baseUrl}/api/tenant/leases/${leaseId}/renewal-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'renew', termMonths: 12, note: 'Happy to extend for 1 year.' }),
      });
      assert.equal(okRes.status, 200);
      assert.equal(mockLease.renewalStatus, 'requested');
      assert.equal(mockLease.renewalTermMonths, 12);

      const dupRes = await fetch(`${baseUrl}/api/tenant/leases/${leaseId}/renewal-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'move_out' }),
      });
      assert.equal(dupRes.status, 409);
    } finally {
      server.close();
    }
  });
});
