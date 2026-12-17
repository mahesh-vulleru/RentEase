import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import userRoutes from '../routes/userRoutes.js';

function startTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/users', userRoutes);
  const server = http.createServer(app);
  return new Promise<{ server: http.Server; baseUrl: string }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

describe('Tenant account settings & security endpoints', () => {
  const origFindById = User.findById.bind(User);
  const origFindByIdAndUpdate = User.findByIdAndUpdate.bind(User);

  afterEach(() => {
    User.findById = origFindById;
    User.findByIdAndUpdate = origFindByIdAndUpdate;
  });

  function mockTenantAuth() {
    return jwt.sign({ id: 'u1', role: 'tenant', tokenVersion: 0 }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('requires authentication for settings and password endpoints', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/users/settings`);
      assert.equal(res.status, 401);
    } finally {
      server.close();
    }
  });

  it('loads and validates/updates notification preferences', async () => {
    const token = mockTenantAuth();
    User.findById = (() => ({
      select: async () => ({
        id: 'u1',
        role: 'tenant',
        email: 't@example.com',
        name: 'Tenant',
        isActive: true,
        tokenVersion: 0,
        notificationPreferences: { emailUpdates: true, paymentReminders: false },
      }),
    })) as unknown as typeof User.findById;

    User.findByIdAndUpdate = (() => ({
      select: async () => ({
        id: 'u1',
        notificationPreferences: {
          emailUpdates: false,
          applicationAlerts: true,
          paymentReminders: true,
          maintenanceUpdates: true,
          securityAlerts: true,
        },
      }),
    })) as unknown as typeof User.findByIdAndUpdate;

    const { server, baseUrl } = await startTestServer();
    try {
      const getRes = await fetch(`${baseUrl}/api/users/settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(getRes.status, 200);
      const getBody = (await getRes.json()) as { notificationPreferences: Record<string, boolean> };
      assert.equal(getBody.notificationPreferences.paymentReminders, false);

      const badPut = await fetch(`${baseUrl}/api/users/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ notificationPreferences: { emailUpdates: 'yes' } }),
      });
      assert.equal(badPut.status, 400);

      const okPut = await fetch(`${baseUrl}/api/users/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ notificationPreferences: { emailUpdates: false } }),
      });
      assert.equal(okPut.status, 200);
    } finally {
      server.close();
    }
  });

  it('validates current password, updates password, and increments tokenVersion', async () => {
    const token = mockTenantAuth();
    const mockUserDoc = {
      id: 'u1',
      role: 'tenant',
      email: 't@example.com',
      name: 'Tenant',
      isActive: true,
      password: 'OldPassword1',
      tokenVersion: 0,
      comparePassword: async (pw: string) => pw === 'OldPassword1',
      save: async () => undefined,
    };

    User.findById = (() => ({
      select: async () => mockUserDoc,
    })) as unknown as typeof User.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const wrongCurrent = await fetch(`${baseUrl}/api/users/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ currentPassword: 'WrongPassword1', newPassword: 'NewPassword1' }),
      });
      assert.equal(wrongCurrent.status, 401);

      const weakNew = await fetch(`${baseUrl}/api/users/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ currentPassword: 'OldPassword1', newPassword: 'weak' }),
      });
      assert.equal(weakNew.status, 400);

      const okRes = await fetch(`${baseUrl}/api/users/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ currentPassword: 'OldPassword1', newPassword: 'NewPassword1' }),
      });
      assert.equal(okRes.status, 200);
      const okBody = (await okRes.json()) as { token: string };
      assert.ok(okBody.token);
      assert.equal(mockUserDoc.password, 'NewPassword1');
      assert.equal(mockUserDoc.tokenVersion, 1);
    } finally {
      server.close();
    }
  });
});
