import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import authRoutes from '../routes/authRoutes.js';

function startTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  const server = http.createServer(app);
  return new Promise<{ server: http.Server; baseUrl: string }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

describe('Login, logout & /me endpoints', () => {
  const originalFindOne = User.findOne.bind(User);
  const originalFindById = User.findById.bind(User);
  const originalUpdateOne = User.updateOne.bind(User);

  afterEach(() => {
    User.findOne = originalFindOne;
    User.findById = originalFindById;
    User.updateOne = originalUpdateOne;
  });

  it('returns 400 when email or password is missing or malformed', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'bad-email', password: '' }),
      });
      assert.equal(res.status, 400);
    } finally {
      server.close();
    }
  });

  it('returns 401 for invalid password or inactive user', async () => {
    User.findOne = (() => ({
      select: async () => ({
        id: 'u1',
        isActive: false,
        comparePassword: async () => true,
      }),
    })) as unknown as typeof User.findOne;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'tenant@example.com', password: 'Password1' }),
      });
      assert.equal(res.status, 401);
    } finally {
      server.close();
    }
  });

  it('returns token and sanitized user on valid login', async () => {
    User.findOne = (() => ({
      select: async () => ({
        id: 'u2',
        name: 'Tenant User',
        email: 'tenant@example.com',
        role: 'tenant',
        phone: '555-0100',
        isActive: true,
        comparePassword: async (pw: string) => pw === 'Password1',
      }),
    })) as unknown as typeof User.findOne;
    User.updateOne = (async () => ({ modifiedCount: 1 })) as unknown as typeof User.updateOne;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: ' TENANT@Example.com ', password: 'Password1' }),
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { token: string; user: Record<string, unknown> };
      assert.ok(body.token);
      assert.equal(body.user.email, 'tenant@example.com');
      assert.equal('password' in body.user, false);
    } finally {
      server.close();
    }
  });

  it('requires valid bearer token for /logout and /me', async () => {
    const token = jwt.sign({ id: 'u2' }, env.jwtSecret, { expiresIn: '1h' });
    User.findById = (() => ({
      select: async () => ({
        id: 'u2',
        role: 'tenant',
        email: 'tenant@example.com',
        name: 'Tenant User',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const unauthLogout = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST' });
      assert.equal(unauthLogout.status, 401);

      const authLogout = await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(authLogout.status, 200);

      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(meRes.status, 200);
      const meBody = (await meRes.json()) as { user: { id: string; role: string } };
      assert.equal(meBody.user.id, 'u2');
      assert.equal(meBody.user.role, 'tenant');
    } finally {
      server.close();
    }
  });
});
