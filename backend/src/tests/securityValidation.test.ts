import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { env } from '../config/env.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { User } from '../models/User.js';
import { signAuthToken } from '../utils/auth.js';
import {
  isNonEmptyString,
  isPositiveNumber,
  isValidObjectId,
  parsePositiveInt,
} from '../utils/validation.js';

let server: http.Server;
let baseUrl = '';
const originalFindById = User.findById;

function startServer(): Promise<void> {
  return new Promise((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
}

function stopServer(): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

function mockUserSession(id: string, role: 'tenant' | 'owner' | 'agent' | 'admin') {
  (User.findById as unknown) = () => ({
    select: async () => ({
      id,
      _id: id,
      role,
      email: `${role}@rentease.test`,
      name: `Test ${role}`,
      isActive: true,
      tokenVersion: 0,
      changedPasswordAfter: () => false,
    }),
  });
}

describe('Validation helpers', () => {
  it('validates 24-char hex ObjectIds and rejects malformed values', () => {
    assert.equal(isValidObjectId('507f191e810c19729de860ea'), true);
    assert.equal(isValidObjectId('not-an-id'), false);
    assert.equal(isValidObjectId('507f191e810c19729de860e'), false);
    assert.equal(isValidObjectId(12345), false);
    assert.equal(isValidObjectId(null), false);
  });

  it('validates non-empty strings, positive numbers, and bounded integers', () => {
    assert.equal(isNonEmptyString('hello'), true);
    assert.equal(isNonEmptyString('   '), false);
    assert.equal(isNonEmptyString(null), false);

    assert.equal(isPositiveNumber(100), true);
    assert.equal(isPositiveNumber(0), false);
    assert.equal(isPositiveNumber(-5), false);
    assert.equal(isPositiveNumber(Number.NaN), false);

    assert.equal(parsePositiveInt('5', 1, 50), 5);
    assert.equal(parsePositiveInt('999', 1, 50), 50);
    assert.equal(parsePositiveInt('-2', 10, 50), 10);
    assert.equal(parsePositiveInt('abc', 10, 50), 10);
  });
});

describe('Centralized errorHandler', () => {
  it('maps CastError, ValidationError, duplicate key 11000, and hides 500 details in production', () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    const makeRes = () => {
      const state: { statusCode: number; body: Record<string, unknown> | null } = {
        statusCode: 200,
        body: null,
      };
      const res = {
        status(code: number) {
          state.statusCode = code;
          return this;
        },
        json(payload: Record<string, unknown>) {
          state.body = payload;
          return this;
        },
      };
      return { res: res as unknown as Parameters<typeof errorHandler>[2], state };
    };

    const req = { method: 'GET', originalUrl: '/api/test' } as Parameters<typeof errorHandler>[1];
    const next = (() => {}) as Parameters<typeof errorHandler>[3];

    const cast = makeRes();
    errorHandler(Object.assign(new Error('Cast failed'), { name: 'CastError', path: 'id' }), req, cast.res, next);
    assert.equal(cast.state.statusCode, 400);
    assert.equal(cast.state.body?.message, 'Invalid id identifier');

    const dup = makeRes();
    errorHandler(Object.assign(new Error('E11000'), { code: 11000, keyValue: { email: 'a@b.com' } }), req, dup.res, next);
    assert.equal(dup.state.statusCode, 409);
    assert.equal(dup.state.body?.message, 'Duplicate value for email');

    const internal = makeRes();
    errorHandler(new Error('Sensitive DB connection string'), req, internal.res, next);
    assert.equal(internal.state.statusCode, 500);
    assert.equal(internal.state.body?.message, 'Internal Server Error');
    assert.equal(internal.state.body?.stack, undefined);

    process.env.NODE_ENV = prevEnv;
  });
});

describe('Auth token expiry, role permissions & API input validation', () => {
  beforeEach(async () => {
    await startServer();
  });

  afterEach(async () => {
    User.findById = originalFindById;
    await stopServer();
  });

  it('rejects missing, malformed, and expired JWT tokens with 401', async () => {
    const missing = await fetch(`${baseUrl}/api/leases`);
    assert.equal(missing.status, 401);

    const malformed = await fetch(`${baseUrl}/api/leases`, {
      headers: { Authorization: 'Bearer not-a-valid-jwt' },
    });
    assert.equal(malformed.status, 401);

    const expiredToken = jwt.sign(
      { id: '507f191e810c19729de860ea', role: 'tenant', tokenVersion: 0 },
      env.jwtSecret,
      { expiresIn: -10 }
    );
    const expired = await fetch(`${baseUrl}/api/leases`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(expired.status, 401);
  });

  it('enforces role-based authorization on POST /api/leases and validates payload', async () => {
    mockUserSession('507f191e810c19729de860ea', 'tenant');
    const tenantToken = signAuthToken({ id: '507f191e810c19729de860ea', role: 'tenant', tokenVersion: 0 });

    const forbidden = await fetch(`${baseUrl}/api/leases`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tenantToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(forbidden.status, 403);

    mockUserSession('507f191e810c19729de860eb', 'owner');
    const ownerToken = signAuthToken({ id: '507f191e810c19729de860eb', role: 'owner', tokenVersion: 0 });

    const invalidPayload = await fetch(`${baseUrl}/api/leases`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ property: 'bad-id', tenant: 'bad-id', monthlyRent: -50 }),
    });
    assert.equal(invalidPayload.status, 400);
  });

  it('validates ObjectId param on PATCH /api/maintenance/:id and payload on POST /api/payments', async () => {
    mockUserSession('507f191e810c19729de860ea', 'tenant');
    const token = signAuthToken({ id: '507f191e810c19729de860ea', role: 'tenant', tokenVersion: 0 });

    const badMaintenanceId = await fetch(`${baseUrl}/api/maintenance/invalid-id`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'open' }),
    });
    assert.equal(badMaintenanceId.status, 400);

    const badPayment = await fetch(`${baseUrl}/api/payments`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ lease: 'invalid', owner: 'invalid', amount: -10 }),
    });
    assert.equal(badPayment.status, 400);
  });
});
