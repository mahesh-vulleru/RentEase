import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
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
    lean: async () => result,
  };
  return chain;
}

describe('GET /api/v1/owner/dashboard/income', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rejects unauthenticated and non-owner requests', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const unauth = await fetch(`${baseUrl}/api/v1/owner/dashboard/income`);
      assert.equal(unauth.status, 401);

      mock.method(User, 'findById', () => ({
        select: async () => ({ id: 'agent-1', role: 'agent', email: 'a@e.com', name: 'Agent', isActive: true }),
      }));
      const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
      const forbidden = await fetch(`${baseUrl}/api/v1/owner/dashboard/income`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);
    } finally {
      server.close();
    }
  });

  it('counts only paid payments as received income, separates pending/overdue, and applies date filters', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'owner-1', role: 'owner', email: 'o@e.com', name: 'Owner', isActive: true }),
    }));

    const now = new Date();
    let capturedFilter: Record<string, unknown> = {};
    mock.method(Payment, 'find', (filter: Record<string, unknown>) => {
      capturedFilter = filter;
      return mockQuery([
        { _id: 'pay-1', amount: 2500, status: 'paid', paidDate: now.toISOString() },
        { _id: 'pay-1', amount: 2500, status: 'paid', paidDate: now.toISOString() }, // duplicate id ignored
        { _id: 'pay-2', amount: 1500, status: 'paid', paidDate: '2025-01-10T00:00:00.000Z' },
        { _id: 'pay-3', amount: 1800, status: 'pending', dueDate: now.toISOString() },
        { _id: 'pay-4', amount: 900, status: 'overdue', dueDate: now.toISOString() },
      ]);
    });

    const token = jwt.sign({ id: 'owner-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(
        `${baseUrl}/api/v1/owner/dashboard/income?startDate=2025-01-01&endDate=2026-12-31`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      assert.equal(res.status, 200);
      assert.equal(capturedFilter.owner, 'owner-1');
      assert.ok(capturedFilter.dueDate);

      const body = (await res.json()) as {
        totalRentReceived: number;
        currentMonthIncome: number;
        pendingRentAmount: number;
        overdueRentAmount: number;
        successfulPaymentsCount: number;
      };
      assert.deepEqual(body, {
        totalRentReceived: 4000,
        currentMonthIncome: 2500,
        pendingRentAmount: 1800,
        overdueRentAmount: 900,
        successfulPaymentsCount: 2,
      });
    } finally {
      server.close();
    }
  });
});
