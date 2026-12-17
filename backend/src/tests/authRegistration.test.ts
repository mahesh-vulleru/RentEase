import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import http from 'node:http';
import express from 'express';
import { User } from '../models/User.js';
import authRoutes, { validateRegistrationInput } from '../routes/authRoutes.js';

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

describe('Registration validation & endpoint', () => {
  const originalFindOne = User.findOne.bind(User);
  const originalCreate = User.create.bind(User);

  afterEach(() => {
    User.findOne = originalFindOne;
    User.create = originalCreate;
  });

  it('rejects weak passwords, invalid emails, and admin self-registration', () => {
    const badEmail = validateRegistrationInput({
      name: 'Alex',
      email: 'bad-email',
      password: 'Password1',
      role: 'tenant',
    });
    assert.equal(badEmail.valid, false);
    assert.equal(badEmail.status, 400);

    const weakPassword = validateRegistrationInput({
      name: 'Alex',
      email: 'alex@example.com',
      password: 'short',
      role: 'tenant',
    });
    assert.equal(weakPassword.valid, false);
    assert.equal(weakPassword.status, 400);

    const adminAttempt = validateRegistrationInput({
      name: 'Alex',
      email: 'alex@example.com',
      password: 'Password1',
      role: 'admin',
    });
    assert.equal(adminAttempt.valid, false);
    assert.equal(adminAttempt.status, 403);
  });

  it('returns 409 when email already exists', async () => {
    User.findOne = (async () => ({ id: 'existing-1' })) as unknown as typeof User.findOne;
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Alex Morgan',
          email: 'Alex@Example.com',
          password: 'Password1',
          role: 'tenant',
        }),
      });
      assert.equal(res.status, 409);
      const body = (await res.json()) as { message: string };
      assert.match(body.message, /already exists/i);
    } finally {
      server.close();
    }
  });

  it('registers valid user, normalizes email, and returns token without password', async () => {
    let createdPayload: Record<string, unknown> | undefined;
    User.findOne = (async () => null) as unknown as typeof User.findOne;
    User.create = (async (doc: Record<string, unknown>) => {
      createdPayload = doc;
      return {
        id: 'u-100',
        name: doc.name,
        email: doc.email,
        role: doc.role,
        phone: doc.phone,
      };
    }) as unknown as typeof User.create;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '  Alex Morgan  ',
          email: 'ALEX@EXAMPLE.COM',
          password: 'Password1',
          role: 'tenant',
          phone: '+1 555 010 2030',
        }),
      });
      assert.equal(res.status, 201);
      const body = (await res.json()) as { token: string; user: Record<string, unknown> };
      assert.ok(body.token);
      assert.equal(body.user.email, 'alex@example.com');
      assert.equal(body.user.name, 'Alex Morgan');
      assert.equal('password' in body.user, false);
      assert.equal(createdPayload?.email, 'alex@example.com');
    } finally {
      server.close();
    }
  });
});
