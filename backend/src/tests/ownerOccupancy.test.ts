import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';
import { Agreement } from '../models/Agreement.js';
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
    lean: async () => result,
  };
  return chain;
}

describe('GET /api/v1/owner/dashboard/occupancy', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rejects unauthenticated and non-owner requests', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const unauth = await fetch(`${baseUrl}/api/v1/owner/dashboard/occupancy`);
      assert.equal(unauth.status, 401);

      mock.method(User, 'findById', () => ({
        select: async () => ({ id: 'tenant-1', role: 'tenant', email: 't@e.com', name: 'T', isActive: true }),
      }));
      const token = jwt.sign({ id: 'tenant-1' }, env.jwtSecret);
      const forbidden = await fetch(`${baseUrl}/api/v1/owner/dashboard/occupancy`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(forbidden.status, 403);
    } finally {
      server.close();
    }
  });

  it('avoids double-counting a property with multiple active records', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'owner-1', role: 'owner', email: 'o@e.com', name: 'Owner', isActive: true }),
    }));

    mock.method(Property, 'find', () =>
      mockQuery([
        { _id: 'p1', status: 'rented' },
        { _id: 'p2', status: 'available' },
        { _id: 'p3', status: 'available' },
        { _id: 'p4', status: 'available' },
      ])
    );
    // p1 appears in both Agreement and Lease, p2 appears in Agreement
    mock.method(Agreement, 'find', () => mockQuery([{ property: 'p1' }, { property: 'p2' }]));
    mock.method(Lease, 'find', () => mockQuery([{ property: 'p1' }]));

    const token = jwt.sign({ id: 'owner-1' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/owner/dashboard/occupancy`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        totalProperties: number;
        occupiedProperties: number;
        vacantProperties: number;
        occupancyPercentage: number;
      };
      assert.deepEqual(body, {
        totalProperties: 4,
        occupiedProperties: 2,
        vacantProperties: 2,
        occupancyPercentage: 50,
      });
    } finally {
      server.close();
    }
  });

  it('handles zero properties safely with 0% occupancy', async () => {
    mock.method(User, 'findById', () => ({
      select: async () => ({ id: 'owner-empty', role: 'owner', email: 'o2@e.com', name: 'Owner 2', isActive: true }),
    }));
    mock.method(Property, 'find', () => mockQuery([]));

    const token = jwt.sign({ id: 'owner-empty' }, env.jwtSecret);
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/v1/owner/dashboard/occupancy`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        totalProperties: number;
        occupiedProperties: number;
        vacantProperties: number;
        occupancyPercentage: number;
      };
      assert.deepEqual(body, {
        totalProperties: 0,
        occupiedProperties: 0,
        vacantProperties: 0,
        occupancyPercentage: 0,
      });
    } finally {
      server.close();
    }
  });
});
