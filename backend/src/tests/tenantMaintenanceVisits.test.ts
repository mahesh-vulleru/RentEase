import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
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

function mockQueryChain<T>(result: T) {
  const chain = {
    populate() {
      return chain;
    },
    sort() {
      return chain;
    },
    lean: async () => result,
  };
  return chain;
}

describe('Tenant maintenance & visits management endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origMaintFind = MaintenanceRequest.find.bind(MaintenanceRequest);
  const origMaintFindById = MaintenanceRequest.findById.bind(MaintenanceRequest);
  const origVisitFind = Visit.find.bind(Visit);
  const origVisitFindById = Visit.findById.bind(Visit);

  afterEach(() => {
    User.findById = origUserFindById;
    MaintenanceRequest.find = origMaintFind;
    MaintenanceRequest.findById = origMaintFindById;
    Visit.find = origVisitFind;
    Visit.findById = origVisitFindById;
  });

  function mockTenantAuth(id = '507f1f77bcf86cd799439011', email = 'tenant@example.com') {
    User.findById = (() => ({
      select: async () => ({
        id,
        role: 'tenant',
        email,
        name: 'Tenant User',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;
    return jwt.sign({ id }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('lists maintenance requests with valid status filter and rejects invalid filters', async () => {
    const token = mockTenantAuth();
    let capturedFilter: Record<string, unknown> | undefined;
    MaintenanceRequest.find = ((filter: Record<string, unknown>) => {
      capturedFilter = filter;
      return mockQueryChain([{ _id: 'm1', title: 'AC Repair', status: 'open' }]);
    }) as unknown as typeof MaintenanceRequest.find;

    const { server, baseUrl } = await startTestServer();
    try {
      const badFilter = await fetch(`${baseUrl}/api/tenant/maintenance?status=invalid`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(badFilter.status, 400);

      const okRes = await fetch(`${baseUrl}/api/tenant/maintenance?status=open`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(okRes.status, 200);
      assert.deepEqual(capturedFilter, { tenant: '507f1f77bcf86cd799439011', status: 'open' });
    } finally {
      server.close();
    }
  });

  it('enforces ownership on PATCH /maintenance/:id/close', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011');
    const reqId = '507f1f77bcf86cd799439044';
    const mockReq = {
      _id: reqId,
      tenant: '507f1f77bcf86cd799439099',
      status: 'open',
      resolvedAt: undefined as Date | undefined,
      save: async () => undefined,
    };

    MaintenanceRequest.findById = (async () => mockReq) as unknown as typeof MaintenanceRequest.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const forbidden = await fetch(`${baseUrl}/api/tenant/maintenance/${reqId}/close`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);

      mockReq.tenant = '507f1f77bcf86cd799439011';
      const ok = await fetch(`${baseUrl}/api/tenant/maintenance/${reqId}/close`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(ok.status, 200);
      assert.equal(mockReq.status, 'closed');
    } finally {
      server.close();
    }
  });

  it('enforces ownership and records history on PATCH /visits/:id/cancel', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011', 'tenant@example.com');
    const visitId = '507f1f77bcf86cd799439066';
    const mockVisit = {
      _id: visitId,
      tenantEmail: 'other@example.com',
      status: 'Confirmed',
      history: [] as { status: string; note?: string }[],
      save: async () => undefined,
    };

    Visit.findById = (async () => mockVisit) as unknown as typeof Visit.findById;
    Visit.find = (() => mockQueryChain([mockVisit])) as unknown as typeof Visit.find;

    const { server, baseUrl } = await startTestServer();
    try {
      const listRes = await fetch(`${baseUrl}/api/tenant/visits`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(listRes.status, 200);

      const forbidden = await fetch(`${baseUrl}/api/tenant/visits/${visitId}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);

      mockVisit.tenantEmail = 'tenant@example.com';
      const ok = await fetch(`${baseUrl}/api/tenant/visits/${visitId}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(ok.status, 200);
      assert.equal(mockVisit.status, 'Cancelled');
      assert.equal(mockVisit.history.length, 1);
      assert.equal(mockVisit.history[0].status, 'Cancelled');
    } finally {
      server.close();
    }
  });

  it('validates and reschedules own visit via PATCH /visits/:id/reschedule', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011', 'tenant@example.com');
    const visitId = '507f1f77bcf86cd799439066';
    const futureDate = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const mockVisit = {
      _id: visitId,
      tenantEmail: 'tenant@example.com',
      visitDate: new Date(),
      timeSlot: '10:00 AM',
      status: 'Confirmed',
      history: [] as { status: string; note?: string }[],
      save: async () => undefined,
    };

    Visit.findById = (async () => mockVisit) as unknown as typeof Visit.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const badDate = await fetch(`${baseUrl}/api/tenant/visits/${visitId}/reschedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ visitDate: '2020-01-01', timeSlot: '02:30 PM' }),
      });
      assert.equal(badDate.status, 400);

      const ok = await fetch(`${baseUrl}/api/tenant/visits/${visitId}/reschedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ visitDate: futureDate, timeSlot: '02:30 PM' }),
      });
      assert.equal(ok.status, 200);
      assert.equal(mockVisit.timeSlot, '02:30 PM');
      assert.equal(mockVisit.status, 'Pending');
      assert.equal(mockVisit.history.length, 1);
    } finally {
      server.close();
    }
  });
});
