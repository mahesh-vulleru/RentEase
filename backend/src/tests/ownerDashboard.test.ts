import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';
import { Payment } from '../models/Payment.js';
import { Lease } from '../models/Lease.js';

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
    limit: () => chain,
    lean: async () => result,
  };
  return chain;
}

describe('GET /api/v1/owner/dashboard', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rejects unauthenticated and non-owner requests', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const unauth = await fetch(`${baseUrl}/api/v1/owner/dashboard`);
      assert.equal(unauth.status, 401);

      mock.method(User, 'findById', () => ({
        select: async () => ({ id: 'agent-1', role: 'agent', email: 'a@e.com', name: 'Agent', isActive: true }),
      }));
      const token = jwt.sign({ id: 'agent-1' }, env.jwtSecret);
      const forbidden = await fetch(`${baseUrl}/api/v1/owner/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);
    } finally {
      server.close();
    }
  });

  it('calculates occupancy, verified paid income, and enforces ownership isolation', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'owner-1', role: 'owner', email: 'o@e.com', name: 'Owner One', isActive: true }),
    }));

    const propFilters: unknown[] = [];
    let countCall = 0;
    mock.method(Property, 'countDocuments', async (filter: unknown) => {
      propFilters.push(filter);
      countCall += 1;
      if (countCall === 1) return 4; // total
      if (countCall === 2) return 3; // occupied
      return 1; // vacant
    });
    mock.method(Property, 'find', () => mockQuery([]));
    mock.method(Payment, 'find', () => mockQuery([{ amount: 2000 }, { amount: 1500 }]));
    mock.method(Payment, 'countDocuments', async () => 2);
    mock.method(Lease, 'find', () => mockQuery([]));

    const token = jwt.sign({ id: 'owner-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/owner/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        owner: { name: string };
        summary: {
          totalProperties: number;
          occupiedProperties: number;
          vacantProperties: number;
          occupancyPercentage: number;
          totalRentalIncome: number;
          pendingRentPayments: number;
        };
      };

      assert.equal(body.owner.name, 'Owner One');
      assert.deepEqual(propFilters[0], { owner: 'owner-1' });
      assert.deepEqual(body.summary, {
        totalProperties: 4,
        occupiedProperties: 3,
        vacantProperties: 1,
        occupancyPercentage: 75,
        totalRentalIncome: 3500,
        pendingRentPayments: 2,
      });
    } finally {
      server.close();
    }
  });

  it('handles empty owner dashboard state cleanly', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'owner-2', role: 'owner', email: 'o2@e.com', name: 'Owner Two', isActive: true }),
    }));
    mock.method(Property, 'countDocuments', async () => 0);
    mock.method(Property, 'find', () => mockQuery([]));
    mock.method(Payment, 'find', () => mockQuery([]));
    mock.method(Payment, 'countDocuments', async () => 0);
    mock.method(Lease, 'find', () => mockQuery([]));

    const token = jwt.sign({ id: 'owner-2' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/owner/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        summary: { occupancyPercentage: number; totalRentalIncome: number };
        recentProperties: unknown[];
        recentActivity: unknown[];
      };
      assert.equal(body.summary.occupancyPercentage, 0);
      assert.equal(body.summary.totalRentalIncome, 0);
      assert.deepEqual(body.recentProperties, []);
      assert.deepEqual(body.recentActivity, []);
    } finally {
      server.close();
    }
  });
});
