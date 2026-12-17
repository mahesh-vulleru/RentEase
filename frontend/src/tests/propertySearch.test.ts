import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Property } from '../types';
import {
  buildPropertySearchQuery,
  DEFAULT_PROPERTY_FILTERS,
  filterAndSortProperties,
} from '../utils/propertySearch';

const sampleList: Property[] = [
  {
    _id: '1',
    title: 'Loft A',
    description: 'Downtown loft',
    address: { street: '1 Main', city: 'Austin', state: 'TX', zipCode: '78701', country: 'USA' },
    price: 2200,
    type: 'apartment',
    bedrooms: 1,
    bathrooms: 1,
    areaSqFt: 800,
    status: 'available',
    amenities: [],
    images: [],
  },
  {
    _id: '2',
    title: 'House B',
    description: 'Suburban family home',
    address: { street: '2 Oak', city: 'Seattle', state: 'WA', zipCode: '98101', country: 'USA' },
    price: 3500,
    type: 'house',
    bedrooms: 3,
    bathrooms: 2,
    areaSqFt: 1800,
    status: 'rented',
    amenities: [],
    images: [],
  },
];

describe('Property search & filter helpers', () => {
  it('builds backend query params from active filters', () => {
    const url = buildPropertySearchQuery({
      ...DEFAULT_PROPERTY_FILTERS,
      query: 'Austin',
      type: 'apartment',
      bedrooms: '2',
      maxPrice: '3000',
    });
    assert.equal(url, '/properties?search=Austin&type=apartment&bedrooms=2&maxPrice=3000');
  });

  it('filters by type, bedrooms, price range, and sorts cleanly', () => {
    const filtered = filterAndSortProperties(sampleList, {
      ...DEFAULT_PROPERTY_FILTERS,
      type: 'apartment',
      maxPrice: '2500',
    });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0]._id, '1');

    const sorted = filterAndSortProperties(sampleList, {
      ...DEFAULT_PROPERTY_FILTERS,
      sort: 'price_desc',
    });
    assert.equal(sorted[0]._id, '2');
  });
});
