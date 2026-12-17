import { PROPERTY_STATUSES, PROPERTY_TYPES, PropertyStatus, PropertyType } from '../models/Property.js';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function isNonNegativeNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function validateCommonFields(body: Record<string, unknown>, errors: string[]): void {
  if (body.type !== undefined && !PROPERTY_TYPES.includes(body.type as PropertyType)) {
    errors.push(`type must be one of: ${PROPERTY_TYPES.join(', ')}`);
  }

  if (body.status !== undefined && !PROPERTY_STATUSES.includes(body.status as PropertyStatus)) {
    errors.push(`status must be one of: ${PROPERTY_STATUSES.join(', ')}`);
  }

  if (body.monthlyRent !== undefined && !isNonNegativeNumber(body.monthlyRent)) {
    errors.push('monthlyRent must be a non-negative number');
  }

  if (body.price !== undefined && !isNonNegativeNumber(body.price)) {
    errors.push('price must be a non-negative number');
  }

  if (body.securityDeposit !== undefined && !isNonNegativeNumber(body.securityDeposit)) {
    errors.push('securityDeposit must be a non-negative number');
  }

  if (body.bedrooms !== undefined && !isNonNegativeNumber(body.bedrooms)) {
    errors.push('bedrooms must be a non-negative number');
  }

  if (body.bathrooms !== undefined && !isNonNegativeNumber(body.bathrooms)) {
    errors.push('bathrooms must be a non-negative number');
  }

  if (body.areaSqFt !== undefined && !isNonNegativeNumber(body.areaSqFt)) {
    errors.push('areaSqFt must be a non-negative number');
  }

  if (body.amenities !== undefined) {
    if (!Array.isArray(body.amenities) || !body.amenities.every((item) => typeof item === 'string')) {
      errors.push('amenities must be an array of strings');
    }
  }

  if (body.location !== undefined) {
    if (typeof body.location !== 'object' || body.location === null) {
      errors.push('location must be an object');
    } else {
      const loc = body.location as Record<string, unknown>;
      if (loc.lat !== undefined && (typeof loc.lat !== 'number' || loc.lat < -90 || loc.lat > 90)) {
        errors.push('location.lat must be a number between -90 and 90');
      }
      if (loc.lng !== undefined && (typeof loc.lng !== 'number' || loc.lng < -180 || loc.lng > 180)) {
        errors.push('location.lng must be a number between -180 and 180');
      }
    }
  }
}

export function validateCreateProperty(body: Record<string, unknown>): ValidationResult {
  const errors: string[] = [];

  if (!isNonEmptyString(body.title)) {
    errors.push('title is required');
  }
  if (!isNonEmptyString(body.description)) {
    errors.push('description is required');
  }

  if (typeof body.address !== 'object' || body.address === null) {
    errors.push('address is required');
  } else {
    const addr = body.address as Record<string, unknown>;
    if (!isNonEmptyString(addr.street)) errors.push('address.street is required');
    if (!isNonEmptyString(addr.city)) errors.push('address.city is required');
    if (!isNonEmptyString(addr.state)) errors.push('address.state is required');
    if (!isNonEmptyString(addr.zipCode)) errors.push('address.zipCode is required');
  }

  if (body.monthlyRent === undefined && body.price === undefined) {
    errors.push('monthlyRent is required');
  }
  if (body.securityDeposit === undefined) {
    errors.push('securityDeposit is required');
  }
  if (body.bedrooms === undefined) {
    errors.push('bedrooms is required');
  }
  if (body.bathrooms === undefined) {
    errors.push('bathrooms is required');
  }

  validateCommonFields(body, errors);

  return { valid: errors.length === 0, errors };
}

export function validateUpdateProperty(body: Record<string, unknown>): ValidationResult {
  const errors: string[] = [];

  if (body.title !== undefined && !isNonEmptyString(body.title)) {
    errors.push('title cannot be empty');
  }
  if (body.description !== undefined && !isNonEmptyString(body.description)) {
    errors.push('description cannot be empty');
  }

  if (body.address !== undefined) {
    if (typeof body.address !== 'object' || body.address === null) {
      errors.push('address must be an object');
    } else {
      const addr = body.address as Record<string, unknown>;
      if (addr.street !== undefined && !isNonEmptyString(addr.street)) {
        errors.push('address.street cannot be empty');
      }
      if (addr.city !== undefined && !isNonEmptyString(addr.city)) {
        errors.push('address.city cannot be empty');
      }
      if (addr.state !== undefined && !isNonEmptyString(addr.state)) {
        errors.push('address.state cannot be empty');
      }
      if (addr.zipCode !== undefined && !isNonEmptyString(addr.zipCode)) {
        errors.push('address.zipCode cannot be empty');
      }
    }
  }

  validateCommonFields(body, errors);

  return { valid: errors.length === 0, errors };
}
