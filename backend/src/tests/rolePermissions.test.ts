import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express, { type Response as ExpressResponse } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import {
  type AuthRequest,
  authorize,
  authorizeSelfOrAdmin,
  requirePermission,
} from '../middleware/auth.js';
import { User } from '../models/User.js';
import authRoutes from '../routes/authRoutes.js';
import { hasPermission, ROLE_PERMISSIONS } from '../utils/permissions.js';

function mockResponse() {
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
  } as unknown as ExpressResponse;
  return { res, state };
}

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

describe('Role & permission authorization contract', () => {
  const originalFindById = User.findById.bind(User);

  afterEach(() => {
    User.findById = originalFindById;
  });

  it('defines permissions for tenant, owner, agent, and admin roles', () => {
    assert.equal(hasPermission('tenant', 'applications:create'), true);
    assert.equal(hasPermission('tenant', 'properties:write'), false);
    assert.equal(hasPermission('owner', 'properties:write'), true);
    assert.equal(hasPermission('agent', 'properties:delete'), false);
    assert.equal(hasPermission('admin', 'users:manage'), true);
    assert.ok(ROLE_PERMISSIONS.tenant.includes('dashboard:tenant'));
  });

  it('enforces authorize() and requirePermission() boundaries', () => {
    const tenantReq = {
      user: { id: 't1', role: 'tenant', email: 't1@example.com', name: 'Tenant' },
    } as AuthRequest;
    const ownerReq = {
      user: { id: 'o1', role: 'owner', email: 'o1@example.com', name: 'Owner' },
    } as AuthRequest;

    const { res: res403, state: s403 } = mockResponse();
    let called = false;
    authorize('owner', 'admin')(tenantReq, res403, () => {
      called = true;
    });
    assert.equal(called, false);
    assert.equal(s403.statusCode, 403);

    const { res: resPerm403, state: perm403 } = mockResponse();
    requirePermission('properties:write')(tenantReq, resPerm403, () => {
      called = true;
    });
    assert.equal(called, false);
    assert.equal(perm403.statusCode, 403);

    const { res: res200 } = mockResponse();
    requirePermission('properties:write')(ownerReq, res200, () => {
      called = true;
    });
    assert.equal(called, true);
  });

  it('enforces tenant data isolation in authorizeSelfOrAdmin()', () => {
    const tenantReq = {
      user: { id: 'tenant-1', role: 'tenant', email: 't@example.com', name: 'T1' },
      params: { id: 'tenant-2' },
    } as unknown as AuthRequest;

    const { res: crossRes, state: crossState } = mockResponse();
    let crossAllowed = false;
    authorizeSelfOrAdmin((r) => String(r.params.id ?? ''))(tenantReq, crossRes, () => {
      crossAllowed = true;
    });
    assert.equal(crossAllowed, false);
    assert.equal(crossState.statusCode, 403);

    tenantReq.params.id = 'tenant-1';
    let selfAllowed = false;
    authorizeSelfOrAdmin((r) => String(r.params.id ?? ''))(tenantReq, crossRes, () => {
      selfAllowed = true;
    });
    assert.equal(selfAllowed, true);

    const adminReq = {
      user: { id: 'admin-1', role: 'admin', email: 'a@example.com', name: 'Admin' },
      params: { id: 'tenant-2' },
    } as unknown as AuthRequest;
    let adminAllowed = false;
    authorizeSelfOrAdmin((r) => String(r.params.id ?? ''))(adminReq, crossRes, () => {
      adminAllowed = true;
    });
    assert.equal(adminAllowed, true);
  });

  it('serves role permissions at GET /api/auth/permissions', async () => {
    const token = jwt.sign({ id: 'u-agent' }, env.jwtSecret, { expiresIn: '1h' });
    User.findById = (() => ({
      select: async () => ({
        id: 'u-agent',
        role: 'agent',
        email: 'agent@example.com',
        name: 'Agent',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;

    const { server, baseUrl } = await startTestServer();
    try {
      const unauth = await fetch(`${baseUrl}/api/auth/permissions`);
      assert.equal(unauth.status, 401);

      const authRes = await fetch(`${baseUrl}/api/auth/permissions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(authRes.status, 200);
      const body = (await authRes.json()) as { role: string; permissions: string[] };
      assert.equal(body.role, 'agent');
      assert.ok(body.permissions.includes('dashboard:agent'));
      assert.equal(body.permissions.includes('users:manage'), false);
    } finally {
      server.close();
    }
  });
});
