import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Payment } from '../models/Payment.js';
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

function mockPopulateChain<T>(result: T) {
  const chain = {
    populate() {
      return chain;
    },
    lean: async () => result,
  };
  return chain;
}

describe('GET /api/tenant/payments/:id/receipt', () => {
  const origUserFindById = User.findById.bind(User);
  const origPaymentFindById = Payment.findById.bind(Payment);

  afterEach(() => {
    User.findById = origUserFindById;
    Payment.findById = origPaymentFindById;
  });

  function mockTenantAuth(id = '507f1f77bcf86cd799439011') {
    User.findById = (() => ({
      select: async () => ({
        id,
        role: 'tenant',
        email: 'tenant@example.com',
        name: 'Alex Tenant',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;
    return jwt.sign({ id }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('rejects cross-tenant access (403) and unpaid invoices (400)', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011');
    const paymentId = '507f1f77bcf86cd799439055';

    Payment.findById = (() =>
      mockPopulateChain({
        _id: paymentId,
        tenant: { _id: '507f1f77bcf86cd799439099', name: 'Other' },
        status: 'paid',
      })) as unknown as typeof Payment.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const forbidden = await fetch(`${baseUrl}/api/tenant/payments/${paymentId}/receipt`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);

      Payment.findById = (() =>
        mockPopulateChain({
          _id: paymentId,
          tenant: { _id: '507f1f77bcf86cd799439011', name: 'Alex Tenant' },
          status: 'pending',
        })) as unknown as typeof Payment.findById;

      const unpaid = await fetch(`${baseUrl}/api/tenant/payments/${paymentId}/receipt`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(unpaid.status, 400);
    } finally {
      server.close();
    }
  });

  it('returns structured receipt for tenant own paid invoice', async () => {
    const token = mockTenantAuth('507f1f77bcf86cd799439011');
    const paymentId = '507f1f77bcf86cd799439055';

    Payment.findById = (() =>
      mockPopulateChain({
        _id: paymentId,
        amount: 2600,
        dueDate: '2026-12-01T00:00:00.000Z',
        paidDate: '2026-12-01T10:00:00.000Z',
        status: 'paid',
        method: 'ach',
        transactionRef: 'TXN-AB12CD34',
        tenant: { _id: '507f1f77bcf86cd799439011', name: 'Alex Tenant', email: 'tenant@example.com' },
        owner: { name: 'Pat Owner' },
        lease: {
          property: {
            title: 'Skyline Loft #4B',
            address: { street: '120 Market St', city: 'San Francisco', state: 'CA', zipCode: '94105' },
          },
        },
      })) as unknown as typeof Payment.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/tenant/payments/${paymentId}/receipt`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        receipt: {
          receiptNumber: string;
          amount: number;
          propertyTitle: string;
          transactionRef: string;
          ownerName: string;
        };
      };
      assert.match(body.receipt.receiptNumber, /^RCPT-/);
      assert.equal(body.receipt.amount, 2600);
      assert.equal(body.receipt.propertyTitle, 'Skyline Loft #4B');
      assert.equal(body.receipt.transactionRef, 'TXN-AB12CD34');
      assert.equal(body.receipt.ownerName, 'Pat Owner');
    } finally {
      server.close();
    }
  });
});
