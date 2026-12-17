import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';
import { Lease } from '../models/Lease.js';
import { Payment } from '../models/Payment.js';

function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function mockQuery<T>(result: T) {
  const chain = {
    select: () => chain,
    populate: () => chain,
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    lean: async () => result,
  };
  return chain;
}

describe('Agent Payments API (/api/v1/agent/payments)', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rejects unauthenticated and non-agent requests', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const unauth = await fetch(`${baseUrl}/api/v1/agent/payments`);
      assert.equal(unauth.status, 401);

      mock.method(User, 'findById', () => ({
        select: async () => ({ id: 'tenant-1', role: 'tenant', email: 't@e.com', name: 'T', isActive: true }),
      }));
      const token = jwt.sign({ id: 'tenant-1' }, env.jwtSecret);
      const forbidden = await fetch(`${baseUrl}/api/v1/agent/payments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);
    } finally {
      server.close();
    }
  });

  it('lists agent-scoped payments with status filter and pagination', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'agent-1', role: 'agent', email: 'a@e.com', name: 'Agent', isActive: true }),
    }));
    mock.method(Property, 'find', () => mockQuery([{ _id: 'prop-1' }]));
    mock.method(Lease, 'find', () => mockQuery([{ _id: 'lease-1' }]));

    let capturedFilter: Record<string, unknown> = {};
    mock.method(Payment, 'find', (filter: Record<string, unknown>) => {
      capturedFilter = filter;
      return mockQuery([]);
    });
    mock.method(Payment, 'countDocuments', async () => 0);

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/agent/payments?status=paid&page=1&limit=10`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      assert.equal(capturedFilter.status, 'paid');
    } finally {
      server.close();
    }
  });

  it('returns receipt only for paid payments and blocks unpaid or unauthorized', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'agent-1', role: 'agent', email: 'a@e.com', name: 'Agent', isActive: true }),
    }));
    mock.method(Property, 'find', () => mockQuery([{ _id: 'prop-1' }]));
    mock.method(Lease, 'find', () => mockQuery([{ _id: 'lease-1' }]));

    const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      mock.method(Payment, 'findOne', () => mockQuery(null));
      const notFound = await fetch(`${baseUrl}/api/v1/agent/payments/other/receipt`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(notFound.status, 404);

      mock.method(Payment, 'findOne', () =>
        mockQuery({ _id: 'pay-1', status: 'pending', amount: 2500 })
      );
      const unpaid = await fetch(`${baseUrl}/api/v1/agent/payments/pay-1/receipt`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(unpaid.status, 400);

      mock.method(Payment, 'findOne', () =>
        mockQuery({
          _id: 'pay-2',
          status: 'paid',
          amount: 2500,
          method: 'ach',
          transactionRef: 'TXN-123',
          paidDate: new Date().toISOString(),
        })
      );
      const paid = await fetch(`${baseUrl}/api/v1/agent/payments/pay-2/receipt`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(paid.status, 200);
      const body = (await paid.json()) as { receipt: { receiptNumber: string; amount: number } };
      assert.equal(body.receipt.amount, 2500);
      assert.ok(body.receipt.receiptNumber.startsWith('RCP-'));
    } finally {
      server.close();
    }
  });
});
