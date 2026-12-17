import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import { User } from '../models/User.js';
import authRoutes from '../routes/authRoutes.js';
import { hashOpaqueToken } from '../utils/auth.js';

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

describe('Forgot & reset password endpoints', () => {
  const originalFindOne = User.findOne.bind(User);
  const originalUpdateOne = User.updateOne.bind(User);

  afterEach(() => {
    User.findOne = originalFindOne;
    User.updateOne = originalUpdateOne;
  });

  it('rejects invalid email on forgot-password', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'not-valid' }),
      });
      assert.equal(res.status, 400);
    } finally {
      server.close();
    }
  });

  it('returns generic 200 and stores hashed token without exposing raw token', async () => {
    let savedHash = '';
    User.findOne = (async () => ({ id: 'u1', isActive: true })) as unknown as typeof User.findOne;
    User.updateOne = (async (_filter: unknown, update: { $set?: { resetPasswordTokenHash?: string } }) => {
      savedHash = update.$set?.resetPasswordTokenHash ?? '';
      return { modifiedCount: 1 };
    }) as unknown as typeof User.updateOne;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'user@example.com' }),
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal('token' in body, false);
      assert.equal('resetToken' in body, false);
      assert.equal(savedHash.length, 64);
    } finally {
      server.close();
    }
  });

  it('rejects invalid or expired reset token on reset-password', async () => {
    User.findOne = (() => ({
      select: async () => null,
    })) as unknown as typeof User.findOne;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'bad-token', password: 'NewPassword1' }),
      });
      assert.equal(res.status, 400);
    } finally {
      server.close();
    }
  });

  it('resets password, clears token fields, and increments tokenVersion', async () => {
    let saved = false;
    const mockUser = {
      password: 'OldPassword1',
      resetPasswordTokenHash: hashOpaqueToken('valid-token'),
      resetPasswordExpiresAt: new Date(Date.now() + 60_000),
      tokenVersion: 2,
      save: async () => {
        saved = true;
      },
    };

    User.findOne = ((filter: { resetPasswordTokenHash?: string }) => ({
      select: async () =>
        filter.resetPasswordTokenHash === hashOpaqueToken('valid-token') ? mockUser : null,
    })) as unknown as typeof User.findOne;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'valid-token', password: 'NewPassword1' }),
      });
      assert.equal(res.status, 200);
      assert.equal(saved, true);
      assert.equal(mockUser.password, 'NewPassword1');
      assert.equal(mockUser.resetPasswordTokenHash, undefined);
      assert.equal(mockUser.resetPasswordExpiresAt, undefined);
      assert.equal(mockUser.tokenVersion, 3);
    } finally {
      server.close();
    }
  });
});
