import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { NextFunction, Response } from 'express';
import { User } from '../models/User.js';
import { AuthRequest, protect } from '../middleware/auth.js';
import {
  extractBearerToken,
  hashOpaqueToken,
  isValidEmail,
  sanitizeUser,
  signAuthToken,
  validatePasswordStrength,
  verifyAuthToken,
} from '../utils/auth.js';

function createMockResponse() {
  const state: { statusCode: number; body: unknown } = { statusCode: 200, body: undefined };
  const res = {
    status(code: number) {
      state.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      state.body = payload;
      return this;
    },
  } as unknown as Response;
  return { res, state };
}

describe('Auth foundation helpers', () => {
  it('validates email format and password strength', () => {
    assert.equal(isValidEmail('tenant@rentease.com'), true);
    assert.equal(isValidEmail('not-an-email'), false);

    assert.equal(validatePasswordStrength('short1'), 'Password must be at least 8 characters long');
    assert.equal(
      validatePasswordStrength('allletters'),
      'Password must contain at least one letter and one number'
    );
    assert.equal(validatePasswordStrength('SecurePass1'), null);
  });

  it('signs and verifies auth tokens with role and tokenVersion', () => {
    const token = signAuthToken({ id: 'user-123', role: 'tenant', tokenVersion: 2 });
    const decoded = verifyAuthToken(token);

    assert.equal(decoded.id, 'user-123');
    assert.equal(decoded.role, 'tenant');
    assert.equal(decoded.tokenVersion, 2);
    assert.throws(() => verifyAuthToken(`${token}tampered`));
  });

  it('extracts bearer tokens safely', () => {
    assert.equal(extractBearerToken(undefined), null);
    assert.equal(extractBearerToken('Basic abc'), null);
    assert.equal(extractBearerToken('Bearer   '), null);
    assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  });

  it('hashes opaque reset tokens deterministically without storing raw token', () => {
    const hash = hashOpaqueToken('raw-reset-token');
    assert.equal(hash.length, 64);
    assert.notEqual(hash, 'raw-reset-token');
    assert.equal(hash, hashOpaqueToken('raw-reset-token'));
  });

  it('sanitizes user records without leaking sensitive fields', () => {
    const doc = new User({
      name: 'Ada Lovelace',
      email: 'ada@rentease.com',
      password: 'Password123',
      role: 'tenant',
      resetPasswordTokenHash: 'secret-hash',
      tokenVersion: 3,
    });

    const safe = sanitizeUser(doc) as unknown as Record<string, unknown>;
    assert.equal(safe.name, 'Ada Lovelace');
    assert.equal(safe.email, 'ada@rentease.com');
    assert.equal(safe.role, 'tenant');
    assert.equal('password' in safe, false);
    assert.equal('resetPasswordTokenHash' in safe, false);
    assert.equal('tokenVersion' in safe, false);
  });

  it('detects password changes issued after token timestamp', () => {
    const user = new User({
      name: 'Ada',
      email: 'ada@rentease.com',
      password: 'Password123',
      role: 'tenant',
      passwordChangedAt: new Date(2000 * 1000),
    });

    assert.equal(user.changedPasswordAfter(1999), true);
    assert.equal(user.changedPasswordAfter(2000), false);
  });
});

describe('protect middleware authentication failures', () => {
  const originalFindById = User.findById.bind(User);

  afterEach(() => {
    User.findById = originalFindById;
  });

  it('rejects requests without a bearer token', async () => {
    const req = { headers: {} } as AuthRequest;
    const { res, state } = createMockResponse();
    let nextCalled = false;
    const next: NextFunction = () => {
      nextCalled = true;
    };

    await protect(req, res, next);
    assert.equal(nextCalled, false);
    assert.equal(state.statusCode, 401);
  });

  it('rejects tokens whose tokenVersion is invalidated', async () => {
    const token = signAuthToken({ id: 'u1', role: 'tenant', tokenVersion: 0 });
    User.findById = (() => ({
      select: async () => ({
        id: 'u1',
        role: 'tenant',
        email: 'u1@rentease.com',
        name: 'Tenant',
        isActive: true,
        tokenVersion: 1,
        changedPasswordAfter: () => false,
      }),
    })) as unknown as typeof User.findById;

    const req = { headers: { authorization: `Bearer ${token}` } } as AuthRequest;
    const { res, state } = createMockResponse();
    let nextCalled = false;

    await protect(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(state.statusCode, 401);
  });

  it('attaches user on valid active session', async () => {
    const token = signAuthToken({ id: 'u2', role: 'tenant', tokenVersion: 1 });
    User.findById = (() => ({
      select: async () => ({
        id: 'u2',
        role: 'tenant',
        email: 'u2@rentease.com',
        name: 'Tenant Two',
        isActive: true,
        tokenVersion: 1,
        changedPasswordAfter: () => false,
      }),
    })) as unknown as typeof User.findById;

    const req = { headers: { authorization: `Bearer ${token}` } } as AuthRequest;
    const { res } = createMockResponse();
    let nextCalled = false;

    await protect(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.deepEqual(req.user, {
      id: 'u2',
      role: 'tenant',
      email: 'u2@rentease.com',
      name: 'Tenant Two',
    });
  });
});
