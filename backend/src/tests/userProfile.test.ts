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

describe('User profile endpoints & isolation', () => {
  const originalFindById = User.findById.bind(User);
  const originalFindByIdAndUpdate = User.findByIdAndUpdate.bind(User);

  afterEach(() => {
    User.findById = originalFindById;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
  });

  it('rejects unauthenticated access to GET /api/users/profile', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/users/profile`);
      assert.equal(res.status, 401);
    } finally {
      server.close();
    }
  });

  it('validates and updates only allowlisted profile fields', async () => {
    const token = jwt.sign({ id: 'u1' }, env.jwtSecret, { expiresIn: '1h' });
    let capturedSet: Record<string, unknown> | undefined;

    User.findById = (() => ({
      select: async () => ({
        id: 'u1',
        name: 'Alex Tenant',
        email: 'alex@example.com',
        role: 'tenant',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;

    User.findByIdAndUpdate = ((_id: unknown, update: { $set?: Record<string, unknown> }) => {
      capturedSet = update.$set;
      return {
        select: async () => ({
          id: 'u1',
          name: capturedSet?.name ?? 'Alex Tenant',
          email: 'alex@example.com',
          role: 'tenant',
          phone: capturedSet?.phone ?? '',
          avatar: capturedSet?.avatar ?? '',
          bio: capturedSet?.bio ?? '',
          address: capturedSet?.address ?? '',
          isActive: true,
        }),
      };
    }) as unknown as typeof User.findByIdAndUpdate;

    const { server, baseUrl } = await startTestServer();
    try {
      const invalidRes = await fetch(`${baseUrl}/api/users/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: 'A', phone: 'bad' }),
      });
      assert.equal(invalidRes.status, 400);

      const validRes = await fetch(`${baseUrl}/api/users/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: 'Alex Updated',
          phone: '+1 555 234 5678',
          bio: 'Looking for a quiet 2BR apartment.',
          role: 'admin',
        }),
      });
      assert.equal(validRes.status, 200);
      const body = (await validRes.json()) as { user: Record<string, unknown> };
      assert.equal(body.user.name, 'Alex Updated');
      assert.equal(body.user.role, 'tenant');
      assert.equal('role' in (capturedSet ?? {}), false);
    } finally {
      server.close();
    }
  });

  it('prevents a tenant from accessing another user profile by ID', async () => {
    const token = jwt.sign({ id: 'tenant-1' }, env.jwtSecret, { expiresIn: '1h' });
    User.findById = (() => ({
      select: async () => ({
        id: 'tenant-1',
        name: 'Tenant One',
        email: 't1@example.com',
        role: 'tenant',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/users/tenant-2`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 403);
    } finally {
      server.close();
    }
  });
});
