import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Application } from '../models/Application.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Payment } from '../models/Payment.js';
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
    lean: async () => result,
  };
  return chain;
}

describe('GET /api/tenant/activity', () => {
  const origUserFindById = User.findById.bind(User);
  const origPaymentFind = Payment.find.bind(Payment);
  const origAppFind = Application.find.bind(Application);
  const origMaintFind = MaintenanceRequest.find.bind(MaintenanceRequest);
  const origVisitFind = Visit.find.bind(Visit);

  afterEach(() => {
    User.findById = origUserFindById;
    Payment.find = origPaymentFind;
    Application.find = origAppFind;
    MaintenanceRequest.find = origMaintFind;
    Visit.find = origVisitFind;
  });

  function mockAuthWithPrefs(prefs: Record<string, boolean>) {
    User.findById = (() => ({
      select: (fields: string) => {
        if (fields === '-password') {
          return Promise.resolve({
            id: '507f1f77bcf86cd799439011',
            role: 'tenant',
            email: 'tenant@example.com',
            name: 'Tenant',
            isActive: true,
          });
        }
        return {
          lean: async () => ({ notificationPreferences: prefs }),
        };
      },
    })) as unknown as typeof User.findById;

    return jwt.sign({ id: '507f1f77bcf86cd799439011' }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('rejects unauthenticated requests and invalid category filters', async () => {
    const token = mockAuthWithPrefs({});
    const { server, baseUrl } = await startTestServer();
    try {
      const unauth = await fetch(`${baseUrl}/api/tenant/activity`);
      assert.equal(unauth.status, 401);

      const badCat = await fetch(`${baseUrl}/api/tenant/activity?category=invalid`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(badCat.status, 400);
    } finally {
      server.close();
    }
  });

  it('respects notificationPreferences and sorts activity items by timestamp', async () => {
    const token = mockAuthWithPrefs({
      paymentReminders: false,
      applicationAlerts: true,
      maintenanceUpdates: true,
    });

    Payment.find = (() =>
      mockQueryChain([
        { _id: 'p1', amount: 2000, status: 'pending', dueDate: '2026-12-20T00:00:00.000Z' },
      ])) as unknown as typeof Payment.find;

    Application.find = (() =>
      mockQueryChain([
        {
          _id: 'a1',
          status: 'approved',
          property: { title: 'Oakwood Loft' },
          updatedAt: '2026-12-17T08:00:00.000Z',
        },
      ])) as unknown as typeof Application.find;

    MaintenanceRequest.find = (() =>
      mockQueryChain([
        {
          _id: 'm1',
          title: 'HVAC Check',
          priority: 'medium',
          status: 'in_progress',
          updatedAt: '2026-12-16T08:00:00.000Z',
        },
      ])) as unknown as typeof MaintenanceRequest.find;

    Visit.find = (() =>
      mockQueryChain([
        {
          _id: 'v1',
          status: 'Confirmed',
          visitDate: '2026-12-18T00:00:00.000Z',
          timeSlot: '11:00 AM',
          property: { title: 'Maple Studio' },
          updatedAt: '2026-12-17T09:00:00.000Z',
        },
      ])) as unknown as typeof Visit.find;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/tenant/activity`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        activity: { category: string; id: string }[];
      };

      assert.equal(body.activity.some((item) => item.category === 'payment'), false);
      assert.equal(body.activity.length, 3);
      assert.equal(body.activity[0].id, 'visit-v1');
      assert.equal(body.activity[1].id, 'app-a1');
      assert.equal(body.activity[2].id, 'maint-m1');
    } finally {
      server.close();
    }
  });
});
