import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Property } from '../types';
import { buildComparisonRows, toggleCompareProperty } from '../utils/propertyComparison';

function makeProp(id: string, price: number): Property {
  return {
    _id: id,
    title: `Home ${id}`,
    description: 'Test',
    address: { street: '1 Main', city: 'Austin', state: 'TX', zipCode: '78701', country: 'USA' },
    price,
    type: 'apartment',
    bedrooms: 2,
    bathrooms: 1,
    areaSqFt: 950,
    status: 'available',
    amenities: ['Parking'],
    images: [],
  };
}

describe('Property comparison helpers', () => {
  it('enforces max 3 compared properties and toggles removal cleanly', () => {
    const p1 = makeProp('1', 2000);
    const p2 = makeProp('2', 2500);
    const p3 = makeProp('3', 3000);
    const p4 = makeProp('4', 3500);

    let list = toggleCompareProperty([], p1).next;
    list = toggleCompareProperty(list, p2).next;
    list = toggleCompareProperty(list, p3).next;
    assert.equal(list.length, 3);

    const capped = toggleCompareProperty(list, p4);
    assert.equal(capped.limitReached, true);
    assert.equal(capped.next.length, 3);

    const removed = toggleCompareProperty(list, p2);
    assert.equal(removed.limitReached, false);
    assert.equal(removed.next.length, 2);
  });

  it('builds structured comparison rows for selected properties', () => {
    const rows = buildComparisonRows([makeProp('1', 2100), makeProp('2', 2800)]);
    const rentRow = rows.find((r) => r.label === 'Monthly Rent');
    assert.deepEqual(rentRow?.values, ['$2,100/mo', '$2,800/mo']);
  });
});
