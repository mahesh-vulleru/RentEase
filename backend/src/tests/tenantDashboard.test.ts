import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Application } from '../models/Application.js';
import { Lease } from '../models/Lease.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Payment } from '../models/Payment.js';
import { SavedProperty } from '../models/SavedProperty.js';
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
    limit() {
      return chain;
    },
    select() {
      return chain;
    },
    lean: async () => result,
  };
  return chain;
}

describe('GET /api/tenant/dashboard', () => {
  const origUserFindById = User.findById.bind(User);
  const origLeaseFind = Lease.find.bind(Lease);
  const origPaymentFind = Payment.find.bind(Payment);
  const origMaintFind = MaintenanceRequest.find.bind(MaintenanceRequest);
  const origMaintCreate = MaintenanceRequest.create.bind(MaintenanceRequest);
  const origAppFind = Application.find.bind(Application);
  const origSavedCount = SavedProperty.countDocuments.bind(SavedProperty);
  const origSavedFind = SavedProperty.find.bind(SavedProperty);
  const origVisitFind = Visit.find.bind(Visit);

  afterEach(() => {
    User.findById = origUserFindById;
    Lease.find = origLeaseFind;
    Payment.find = origPaymentFind;
    MaintenanceRequest.find = origMaintFind;
    MaintenanceRequest.create = origMaintCreate;
    Application.find = origAppFind;
    SavedProperty.countDocuments = origSavedCount;
    SavedProperty.find = origSavedFind;
    Visit.find = origVisitFind;
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/tenant/dashboard`);
      assert.equal(res.status, 401);
    } finally {
      server.close();
    }
  });

  it('rejects non-tenant roles (e.g. owner) with 403', async () => {
    const token = jwt.sign({ id: 'owner-1' }, env.jwtSecret, { expiresIn: '1h' });
    User.findById = (() => ({
      select: async () => ({
        id: 'owner-1',
        role: 'owner',
        email: 'owner@example.com',
        name: 'Owner',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/tenant/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 403);
    } finally {
      server.close();
    }
  });

  it('isolates queries by tenant id and aggregates dashboard overview', async () => {
    const token = jwt.sign({ id: 'tenant-1' }, env.jwtSecret, { expiresIn: '1h' });
    const queriedFilters: Record<string, unknown>[] = [];

    User.findById = (() => ({
      select: async () => ({
        id: 'tenant-1',
        role: 'tenant',
        email: 'tenant@example.com',
        name: 'Tenant One',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;

    SavedProperty.countDocuments = (async () => 2) as unknown as typeof SavedProperty.countDocuments;
    SavedProperty.find = (() => mockQueryChain([
      { _id: 'sp1', property: { _id: 'p1', title: 'Loft 1', price: 2200, status: 'available' } },
    ])) as unknown as typeof SavedProperty.find;
    Visit.find = ((filter: Record<string, unknown>) => {
      queriedFilters.push(filter);
      return mockQueryChain([
        {
          _id: 'v1',
          visitDate: '2027-01-05T00:00:00.000Z',
          timeSlot: '10:00 AM',
          status: 'Confirmed',
          property: { title: 'Maple Studio' },
        },
      ]);
    }) as unknown as typeof Visit.find;

    Lease.find = ((filter: Record<string, unknown>) => {
      queriedFilters.push(filter);
      return mockQueryChain([
        {
          _id: 'l1',
          status: 'active',
          monthlyRent: 2400,
          endDate: '2027-05-01T00:00:00.000Z',
          property: { title: 'Oakwood #3A' },
        },
      ]);
    }) as unknown as typeof Lease.find;

    Payment.find = ((filter: Record<string, unknown>) => {
      queriedFilters.push(filter);
      return mockQueryChain([
        { _id: 'pay1', amount: 2400, dueDate: '2027-01-01T00:00:00.000Z', status: 'pending' },
        { _id: 'pay2', amount: 2400, dueDate: '2026-12-01T00:00:00.000Z', status: 'paid' },
      ]);
    }) as unknown as typeof Payment.find;

    MaintenanceRequest.find = ((filter: Record<string, unknown>) => {
      queriedFilters.push(filter);
      return mockQueryChain([
        { _id: 'm1', title: 'Heater noise', priority: 'medium', status: 'open' },
        { _id: 'm2', title: 'Window latch', priority: 'low', status: 'resolved' },
      ]);
    }) as unknown as typeof MaintenanceRequest.find;

    Application.find = ((filter: Record<string, unknown>) => {
      queriedFilters.push(filter);
      return mockQueryChain([
        { _id: 'app1', status: 'submitted', property: { title: 'Maple Studio' } },
      ]);
    }) as unknown as typeof Application.find;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/tenant/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        overview: {
          activeLeasesCount: number;
          activePropertyTitle: string;
          nextRentDueAmount: number;
          totalPaidAmount: number;
          pendingPaymentsCount: number;
          openMaintenanceCount: number;
          applicationsCount: number;
          savedPropertiesCount: number;
          upcomingVisitsCount: number;
        };
        savedPreview: unknown[];
        upcomingVisits: unknown[];
      };

      assert.equal(body.overview.activeLeasesCount, 1);
      assert.equal(body.overview.activePropertyTitle, 'Oakwood #3A');
      assert.equal(body.overview.nextRentDueAmount, 2400);
      assert.equal(body.overview.totalPaidAmount, 2400);
      assert.equal(body.overview.pendingPaymentsCount, 1);
      assert.equal(body.overview.openMaintenanceCount, 1);
      assert.equal(body.overview.applicationsCount, 1);
      assert.equal(body.overview.savedPropertiesCount, 2);
      assert.equal(body.overview.upcomingVisitsCount, 1);
      assert.equal(body.savedPreview.length, 1);
      assert.equal(body.upcomingVisits.length, 1);

      assert.deepEqual(queriedFilters, [
        { tenant: 'tenant-1' },
        { tenant: 'tenant-1' },
        { tenant: 'tenant-1' },
        { applicant: 'tenant-1' },
        { tenantEmail: 'tenant@example.com', status: { $in: ['Pending', 'Confirmed'] } },
      ]);
    } finally {
      server.close();
    }
  });

  it('validates and creates quick maintenance requests scoped to tenant', async () => {
    const token = jwt.sign({ id: 'tenant-1' }, env.jwtSecret, { expiresIn: '1h' });
    let createdDoc: Record<string, unknown> | undefined;

    User.findById = (() => ({
      select: async () => ({
        id: 'tenant-1',
        role: 'tenant',
        email: 'tenant@example.com',
        name: 'Tenant One',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;

    MaintenanceRequest.create = (async (doc: Record<string, unknown>) => {
      createdDoc = doc;
      return { _id: 'm-new', ...doc };
    }) as unknown as typeof MaintenanceRequest.create;

    const { server, baseUrl } = await startTestServer();
    try {
      const badRes = await fetch(`${baseUrl}/api/tenant/maintenance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: 'ab', description: 'short' }),
      });
      assert.equal(badRes.status, 400);

      const okRes = await fetch(`${baseUrl}/api/tenant/maintenance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          propertyId: '507f1f77bcf86cd799439099',
          title: 'Leaking bathroom sink',
          description: 'Water is dripping steadily beneath the sink trap.',
          priority: 'high',
        }),
      });
      assert.equal(okRes.status, 201);
      assert.equal(createdDoc?.tenant, 'tenant-1');
      assert.equal(createdDoc?.priority, 'high');
    } finally {
      server.close();
    }
  });
});
