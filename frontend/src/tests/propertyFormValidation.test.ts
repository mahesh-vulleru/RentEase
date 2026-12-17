import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_PROPERTY_FORM_VALUES,
  validatePropertyForm,
} from '../utils/propertyFormValidation.ts';

describe('validatePropertyForm', () => {
  it('returns required field errors for initial empty values', () => {
    const errors = validatePropertyForm(INITIAL_PROPERTY_FORM_VALUES);
    assert.equal(errors.title, 'Property title is required');
    assert.equal(errors.description, 'Description is required');
    assert.equal(errors.street, 'Street address is required');
    assert.equal(errors.city, 'City is required');
    assert.equal(errors.state, 'State is required');
    assert.equal(errors.zipCode, 'Zip code is required');
    assert.equal(errors.monthlyRent, 'Monthly rent must be a non-negative number');
    assert.equal(errors.securityDeposit, 'Security deposit must be a non-negative number');
  });

  it('rejects negative rent, deposit, bedrooms, bathrooms, and out-of-range coordinates', () => {
    const errors = validatePropertyForm({
      ...INITIAL_PROPERTY_FORM_VALUES,
      title: 'Test',
      description: 'Test desc',
      street: '123 Main',
      city: 'Austin',
      state: 'TX',
      zipCode: '78701',
      monthlyRent: '-100',
      securityDeposit: '-50',
      bedrooms: '-1',
      bathrooms: '-1',
      lat: '95',
      lng: '-200',
    });

    assert.equal(errors.monthlyRent, 'Monthly rent must be a non-negative number');
    assert.equal(errors.securityDeposit, 'Security deposit must be a non-negative number');
    assert.equal(errors.bedrooms, 'Bedrooms must be 0 or more');
    assert.equal(errors.bathrooms, 'Bathrooms must be 0 or more');
    assert.equal(errors.lat, 'Latitude must be between -90 and 90');
    assert.equal(errors.lng, 'Longitude must be between -180 and 180');
  });

  it('passes with valid property form values', () => {
    const errors = validatePropertyForm({
      ...INITIAL_PROPERTY_FORM_VALUES,
      title: 'Sunny 2BR Apartment',
      description: 'Bright apartment near downtown',
      type: 'apartment',
      monthlyRent: '2200',
      securityDeposit: '2200',
      bedrooms: '2',
      bathrooms: '2',
      street: '123 Main St',
      city: 'Austin',
      state: 'TX',
      zipCode: '78701',
      lat: '30.2672',
      lng: '-97.7431',
      amenities: ['Parking', 'Pool'],
    });

    assert.deepEqual(errors, {});
  });
});
