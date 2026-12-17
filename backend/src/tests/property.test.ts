import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../app.js';
import { env } from '../config/env.js';
import { Property } from '../models/Property.js';
import { User } from '../models/User.js';
import { validateCreateProperty, validateUpdateProperty } from '../utils/propertyValidation.js';

const ownerOneId = new mongoose.Types.ObjectId();
const ownerTwoId = new mongoose.Types.ObjectId();
const tenantId = new mongoose.Types.ObjectId();
const propertyId = new mongoose.Types.ObjectId();

function makeToken(id: mongoose.Types.ObjectId): string {
  return jwt.sign({ id: id.toString() }, env.jwtSecret, { expiresIn: '1h' });
}

const validPropertyPayload = {
  title: 'Sunny 2BR Apartment',
  description: 'Bright apartment near downtown',
  type: 'apartment',
  address: {
    street: '123 Main St',
    city: 'Austin',
    state: 'TX',
    zipCode: '78701',
    country: 'USA',
  },
  location: { lat: 30.2672, lng: -97.7431 },
  monthlyRent: 2200,
  securityDeposit: 2200,
  bedrooms: 2,
  bathrooms: 2,
  areaSqFt: 1050,
  amenities: ['Parking', 'Pool'],
  availability: { isAvailable: true },
};

describe('Property Mongoose Model Validation', () => {
  it('validates a complete property and applies defaults', async () => {
    const doc = new Property({
      ...validPropertyPayload,
      owner: ownerOneId,
    });

    await doc.validate();
    assert.equal(doc.status, 'available');
    assert.equal(doc.availability.isAvailable, true);
    assert.equal(doc.price, 2200);
  });

  it('fails validation when required fields are missing', async () => {
    const doc = new Property({});
    await assert.rejects(() => doc.validate(), (err: mongoose.Error.ValidationError) => {
      assert.ok(err.errors.title);
      assert.ok(err.errors.description);
      assert.ok(err.errors.monthlyRent);
      assert.ok(err.errors.securityDeposit);
      assert.ok(err.errors.bedrooms);
      assert.ok(err.errors.bathrooms);
      assert.ok(err.errors.owner);
      return true;
    });
  });

  it('fails validation for negative rent, deposit, bedrooms, or bathrooms', async () => {
    const doc = new Property({
      ...validPropertyPayload,
      monthlyRent: -100,
      securityDeposit: -50,
      bedrooms: -1,
      bathrooms: -1,
      owner: ownerOneId,
    });

    await assert.rejects(() => doc.validate(), (err: mongoose.Error.ValidationError) => {
      assert.ok(err.errors.monthlyRent);
      assert.ok(err.errors.securityDeposit);
      assert.ok(err.errors.bedrooms);
      assert.ok(err.errors.bathrooms);
      return true;
    });
  });

  it('fails validation for invalid property type or status', async () => {
    const doc = new Property({
      ...validPropertyPayload,
      type: 'castle',
      status: 'unknown',
      owner: ownerOneId,
    });

    await assert.rejects(() => doc.validate(), (err: mongoose.Error.ValidationError) => {
      assert.ok(err.errors.type);
      assert.ok(err.errors.status);
      return true;
    });
  });
});

describe('Property Validation Helpers', () => {
  it('accepts valid create payload', () => {
    const result = validateCreateProperty(validPropertyPayload);
    assert.equal(result.valid, true);
    assert.equal(result.errors.length, 0);
  });

  it('rejects create payload with missing fields and negative rent', () => {
    const result = validateCreateProperty({
      title: '',
      monthlyRent: -10,
    });
    assert.equal(result.valid, false);
    assert.ok(result.errors.includes('title is required'));
    assert.ok(result.errors.includes('monthlyRent must be a non-negative number'));
  });

  it('accepts valid partial update and rejects negative deposit', () => {
    assert.equal(validateUpdateProperty({ monthlyRent: 2500 }).valid, true);
    const invalid = validateUpdateProperty({ securityDeposit: -1 });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.errors.includes('securityDeposit must be a non-negative number'));
  });
});

describe('Property API & Ownership Authorization', () => {
  let server: http.Server;
  let baseUrl: string;

  const origUserFindById = User.findById;
  const origPropFind = Property.find;
  const origPropFindById = Property.findById;
  const origPropCreate = Property.create;
  const origPropFindByIdAndUpdate = Property.findByIdAndUpdate;
  const origPropFindByIdAndDelete = Property.findByIdAndDelete;

  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  afterEach(() => {
    User.findById = origUserFindById;
    Property.find = origPropFind;
    Property.findById = origPropFindById;
    Property.create = origPropCreate;
    Property.findByIdAndUpdate = origPropFindByIdAndUpdate;
    Property.findByIdAndDelete = origPropFindByIdAndDelete;
  });

  function mockAuthUser(id: mongoose.Types.ObjectId, role: 'owner' | 'tenant' | 'admin') {
    User.findById = (() => ({
      select: async () => ({
        id: id.toString(),
        role,
        email: `${role}@example.com`,
        name: `Test ${role}`,
        isActive: true,
      }),
    })) as unknown as typeof User.findById;
  }

  it('GET /api/properties returns list of properties', async () => {
    const mockList = [{ _id: propertyId, ...validPropertyPayload, owner: ownerOneId }];
    Property.find = (() => ({
      populate: () => ({
        populate: () => ({
          sort: async () => mockList,
        }),
      }),
    })) as unknown as typeof Property.find;

    const res = await fetch(`${baseUrl}/api/properties`);
    assert.equal(res.status, 200);
    const data = (await res.json()) as { properties: unknown[] };
    assert.equal(data.properties.length, 1);
  });

  it('GET /api/properties/:id returns 400 for invalid ObjectId', async () => {
    const res = await fetch(`${baseUrl}/api/properties/not-an-id`);
    assert.equal(res.status, 400);
  });

  it('POST /api/properties requires authentication and owner/agent/admin role', async () => {
    const unauth = await fetch(`${baseUrl}/api/properties`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPropertyPayload),
    });
    assert.equal(unauth.status, 401);

    mockAuthUser(tenantId, 'tenant');
    const forbidden = await fetch(`${baseUrl}/api/properties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${makeToken(tenantId)}`,
      },
      body: JSON.stringify(validPropertyPayload),
    });
    assert.equal(forbidden.status, 403);
  });

  it('POST /api/properties validates payload and creates property for owner', async () => {
    mockAuthUser(ownerOneId, 'owner');

    const badRes = await fetch(`${baseUrl}/api/properties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${makeToken(ownerOneId)}`,
      },
      body: JSON.stringify({ title: 'Incomplete' }),
    });
    assert.equal(badRes.status, 400);

    Property.create = (async (doc: Record<string, unknown>) => ({
      _id: propertyId,
      ...doc,
    })) as unknown as typeof Property.create;

    const okRes = await fetch(`${baseUrl}/api/properties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${makeToken(ownerOneId)}`,
      },
      body: JSON.stringify({ ...validPropertyPayload, owner: ownerTwoId.toString() }),
    });
    assert.equal(okRes.status, 201);
    const body = (await okRes.json()) as { property: { owner: string } };
    assert.equal(body.property.owner, ownerOneId.toString());
  });

  it('PUT /api/properties/:id blocks non-owner and allows owner', async () => {
    Property.findById = (async () => ({
      _id: propertyId,
      owner: ownerOneId,
    })) as unknown as typeof Property.findById;

    mockAuthUser(ownerTwoId, 'owner');
    const forbidden = await fetch(`${baseUrl}/api/properties/${propertyId.toString()}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${makeToken(ownerTwoId)}`,
      },
      body: JSON.stringify({ monthlyRent: 2500 }),
    });
    assert.equal(forbidden.status, 403);

    mockAuthUser(ownerOneId, 'owner');
    Property.findByIdAndUpdate = (async () => ({
      _id: propertyId,
      ...validPropertyPayload,
      monthlyRent: 2500,
      owner: ownerOneId,
    })) as unknown as typeof Property.findByIdAndUpdate;

    const ok = await fetch(`${baseUrl}/api/properties/${propertyId.toString()}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${makeToken(ownerOneId)}`,
      },
      body: JSON.stringify({ monthlyRent: 2500 }),
    });
    assert.equal(ok.status, 200);
    const data = (await ok.json()) as { property: { monthlyRent: number } };
    assert.equal(data.property.monthlyRent, 2500);
  });

  it('PATCH /api/properties/:id/archive blocks non-owner and archives for owner', async () => {
    const fakeDoc = {
      _id: propertyId,
      owner: ownerOneId,
      status: 'available',
      availability: { isAvailable: true },
      save: async () => fakeDoc,
    };
    Property.findById = (async () => fakeDoc) as unknown as typeof Property.findById;

    mockAuthUser(ownerTwoId, 'owner');
    const forbidden = await fetch(`${baseUrl}/api/properties/${propertyId.toString()}/archive`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${makeToken(ownerTwoId)}` },
    });
    assert.equal(forbidden.status, 403);

    mockAuthUser(ownerOneId, 'owner');
    const ok = await fetch(`${baseUrl}/api/properties/${propertyId.toString()}/archive`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${makeToken(ownerOneId)}` },
    });
    assert.equal(ok.status, 200);
    const data = (await ok.json()) as { property: { status: string; availability: { isAvailable: boolean } } };
    assert.equal(data.property.status, 'archived');
    assert.equal(data.property.availability.isAvailable, false);
  });

  it('DELETE /api/properties/:id blocks non-owner and deletes for owner', async () => {
    Property.findById = (async () => ({
      _id: propertyId,
      owner: ownerOneId,
    })) as unknown as typeof Property.findById;

    mockAuthUser(ownerTwoId, 'owner');
    const forbidden = await fetch(`${baseUrl}/api/properties/${propertyId.toString()}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${makeToken(ownerTwoId)}` },
    });
    assert.equal(forbidden.status, 403);

    mockAuthUser(ownerOneId, 'owner');
    Property.findByIdAndDelete = (async () => ({ _id: propertyId })) as unknown as typeof Property.findByIdAndDelete;
    const ok = await fetch(`${baseUrl}/api/properties/${propertyId.toString()}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${makeToken(ownerOneId)}` },
    });
    assert.equal(ok.status, 200);
  });
});
