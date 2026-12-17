import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Property } from '../types';
import { buildMapPins, resolvePropertyCoordinates } from '../utils/propertyMap';

function makeProp(id: string, city: string, lat?: number, lng?: number): Property {
  return {
    _id: id,
    title: `Prop ${id}`,
    description: 'Test',
    address: { street: '1 Main', city, state: 'TX', zipCode: '78701', country: 'USA' },
    location: lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
    price: 2400,
    type: 'apartment',
    bedrooms: 2,
    bathrooms: 1,
    status: 'available',
    amenities: [],
    images: [],
  };
}

describe('Map-based property discovery helpers', () => {
  it('prefers explicit coordinates and falls back to city coordinates', () => {
    const explicit = resolvePropertyCoordinates(makeProp('1', 'Austin', 30.3, -97.7), 0);
    assert.deepEqual(explicit, { lat: 30.3, lng: -97.7 });

    const fallback = resolvePropertyCoordinates(makeProp('2', 'San Francisco'), 2);
    assert.equal(fallback.lat, 37.7749);
  });

  it('normalizes pin percentages cleanly within map viewport bounds', () => {
    const pins = buildMapPins([
      makeProp('1', 'San Francisco', 37.77, -122.41),
      makeProp('2', 'Austin', 30.26, -97.74),
    ]);
    assert.equal(pins.length, 2);
    for (const pin of pins) {
      assert.ok(pin.xPercent >= 12 && pin.xPercent <= 90);
      assert.ok(pin.yPercent >= 15 && pin.yPercent <= 85);
    }
  });
});
