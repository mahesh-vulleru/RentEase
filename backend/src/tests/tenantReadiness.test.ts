import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Application } from '../models/Application.js';
import { Lease } from '../models/Lease.js';
import { SavedProperty } from '../models/SavedProperty.js';
import { User } from '../models/User.js';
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

describe('Tenant readiness & emergency contact endpoints', () => {
  const origUserFindById = User.findById.bind(User);
  const origUserUpdate = User.findByIdAndUpdate.bind(User);
  const origSavedCount = SavedProperty.countDocuments.bind(SavedProperty);
  const origAppCount = Application.countDocuments.bind(Application);
  const origLeaseCount = Lease.countDocuments.bind(Lease);

  afterEach(() => {
    User.findById = origUserFindById;
    User.findByIdAndUpdate = origUserUpdate;
    SavedProperty.countDocuments = origSavedCount;
    Application.countDocuments = origAppCount;
    Lease.countDocuments = origLeaseCount;
  });

  function mockTenantAuth() {
    return jwt.sign({ id: '507f1f77bcf86cd799439011' }, env.jwtSecret, { expiresIn: '1h' });
  }

  it('computes tenant readiness score and checklist', async () => {
    const token = mockTenantAuth();
    User.findById = (() => ({
      select: (fields: string) => {
        if (fields === '-password') {
          return Promise.resolve({
            id: '507f1f77bcf86cd799439011',
            role: 'tenant',
            email: 't@example.com',
            name: 'Alex',
            isActive: true,
          });
        }
        return {
          lean: async () => ({
            name: 'Alex',
            phone: '+1 555 010 2030',
            address: 'San Francisco, CA',
            emergencyContact: { name: 'Sam', relationship: 'Sibling', phone: '+1 555 010 9999' },
          }),
        };
      },
    })) as unknown as typeof User.findById;

    SavedProperty.countDocuments = (async () => 1) as unknown as typeof SavedProperty.countDocuments;
    Application.countDocuments = (async () => 0) as unknown as typeof Application.countDocuments;
    Lease.countDocuments = (async () => 0) as unknown as typeof Lease.countDocuments;

    const { server, baseUrl } = await startTestServer();
    try {
      const res = await fetch(`${baseUrl}/api/tenant/readiness`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { score: number; checklist: { id: string; done: boolean }[] };
      assert.equal(body.score, 75);
      assert.equal(body.checklist.find((i) => i.id === 'application')?.done, false);
    } finally {
      server.close();
    }
  });

  it('validates and saves emergency contact via PUT /readiness', async () => {
    const token = mockTenantAuth();
    User.findById = (() => ({
      select: async () => ({
        id: '507f1f77bcf86cd799439011',
        role: 'tenant',
        email: 't@example.com',
        name: 'Alex',
        isActive: true,
      }),
    })) as unknown as typeof User.findById;

    User.findByIdAndUpdate = (() => ({
      select: () => ({
        lean: async () => ({
          emergencyContact: { name: 'Sam', relationship: 'Sibling', phone: '+1 555 010 9999' },
        }),
      }),
    })) as unknown as typeof User.findByIdAndUpdate;

    const { server, baseUrl } = await startTestServer();
    try {
      const badRes = await fetch(`${baseUrl}/api/tenant/readiness`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: 'A', phone: 'bad' }),
      });
      assert.equal(badRes.status, 400);

      const okRes = await fetch(`${baseUrl}/api/tenant/readiness`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: 'Sam', relationship: 'Sibling', phone: '+1 555 010 9999' }),
      });
      assert.equal(okRes.status, 200);
    } finally {
      server.close();
    }
  });
});
