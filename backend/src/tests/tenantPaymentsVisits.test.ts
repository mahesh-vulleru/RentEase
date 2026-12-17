import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Lease } from '../models/Lease.js';
import { Payment } from '../models/Payment.js';
import { Property } from '../models/Property.js';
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

describe('Tenant payments & visit scheduling endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origLeaseFind = Lease.find.bind(Lease);
  const origPaymentFind = Payment.find.bind(Payment);
  const origPaymentFindById = Payment.findById.bind(Payment);
  const origPropertyFindById = Property.findById.bind(Property);
  const origVisitCreate = Visit.create.bind(Visit);

  afterEach(() => {
    User.findById = origUserFindById;
    Lease.find = origLeaseFind;
    Payment.find = origPaymentFind;
    Payment.findById = origPaymentFindById;
    Property.findById = origPropertyFindById;
    Visit.create = origVisitCreate;
  });

  function mockTenantAuth(id = '507f1f77bcf86cd799439011') {
    User.findById = (() => ({
      select: async () => ({
        id,
        role: 'tenant',
        email: 'tenant@example.com',
        name: 'Tenant User',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;
    return jwt.sign({ id }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('lists tenant leases and payment/deposit totals scoped to tenant', async () => {
    const token = mockTenantAuth();
    Lease.find = (() =>
      mockQueryChain([
        { _id: 'l1', status: 'active', monthlyRent: 2200, securityDeposit: 3000, depositStatus: 'held' },
      ])) as unknown as typeof Lease.find;
    Payment.find = (() =>
      mockQueryChain([
        { _id: 'p1', amount: 2200, status: 'paid' },
        { _id: 'p2', amount: 2200, status: 'pending' },
      ])) as unknown as typeof Payment.find;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/tenant/payments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        summary: {
          totalPaid: number;
          totalPending: number;
          totalOverdue: number;
          totalDepositHeld: number;
          totalDepositRefunded: number;
        };
      };
      assert.equal(body.summary.totalPaid, 2200);
      assert.equal(body.summary.totalPending, 2200);
      assert.equal(body.summary.totalOverdue, 0);
      assert.equal(body.summary.totalDepositHeld, 3000);
      assert.equal(body.summary.totalDepositRefunded, 0);
    } finally {
      server.close();
    }
  });

  it('enforces ownership and records rent payment via POST /payments/:id/pay', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011');
    const paymentId = '507f1f77bcf86cd799439055';

    const mockInvoice = {
      _id: paymentId,
      tenant: '507f1f77bcf86cd799439099',
      status: 'pending',
      method: undefined as string | undefined,
      transactionRef: undefined as string | undefined,
      paidDate: undefined as Date | undefined,
      save: async () => undefined,
    };

    Payment.findById = (async () => mockInvoice) as unknown as typeof Payment.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const forbidden = await fetch(`${baseUrl}/api/tenant/payments/${paymentId}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ method: 'card' }),
      });
      assert.equal(forbidden.status, 403);

      mockInvoice.tenant = '507f1f77bcf86cd799439011';
      const paidRes = await fetch(`${baseUrl}/api/tenant/payments/${paymentId}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ method: 'ach' }),
      });
      assert.equal(paidRes.status, 200);
      assert.equal(mockInvoice.status, 'paid');
      assert.equal(mockInvoice.method, 'ach');
      assert.match(mockInvoice.transactionRef ?? '', /^TXN-/);
    } finally {
      server.close();
    }
  });

  it('validates and schedules a property visit via POST /visits', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011');
    const propertyId = '507f1f77bcf86cd799439077';
    const ownerId = '507f1f77bcf86cd799439033';
    const futureDate = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    let createdVisit: Record<string, unknown> | undefined;

    Property.findById = (() => ({
      lean: async () => ({ _id: propertyId, owner: ownerId }),
    })) as unknown as typeof Property.findById;

    Visit.create = (async (doc: Record<string, unknown>) => {
      createdVisit = doc;
      return { _id: 'v1', ...doc };
    }) as unknown as typeof Visit.create;

    const { server, baseUrl } = await startTestServer();
    try {
      const badDate = await fetch(`${baseUrl}/api/tenant/visits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ propertyId, visitDate: '2020-01-01', timeSlot: '10:00 AM' }),
      });
      assert.equal(badDate.status, 400);

      const okRes = await fetch(`${baseUrl}/api/tenant/visits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          propertyId,
          visitDate: futureDate,
          timeSlot: '02:30 PM',
          notes: 'Interested in 12-month lease.',
        }),
      });
      assert.equal(okRes.status, 201);
      assert.equal(createdVisit?.agent, ownerId);
      assert.equal(createdVisit?.tenantEmail, 'tenant@example.com');
      assert.equal(createdVisit?.status, 'Pending');
    } finally {
      server.close();
    }
  });
});
