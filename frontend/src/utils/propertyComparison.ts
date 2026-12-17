import { Property } from '../types';

export const MAX_COMPARE_PROPERTIES = 3;

export function toggleCompareProperty(
  current: Property[],
  property: Property
): { next: Property[]; limitReached: boolean } {
  const exists = current.some((item) => item._id === property._id);
  if (exists) {
    return { next: current.filter((item) => item._id !== property._id), limitReached: false };
  }
  if (current.length >= MAX_COMPARE_PROPERTIES) {
    return { next: current, limitReached: true };
  }
  return { next: [...current, property], limitReached: false };
}

export interface ComparisonRow {
  label: string;
  values: string[];
}

export function buildComparisonRows(properties: Property[]): ComparisonRow[] {
  return [
    {
      label: 'Monthly Rent',
      values: properties.map((p) => `$${(p.monthlyRent ?? p.price).toLocaleString()}/mo`),
    },
    {
      label: 'Type',
      values: properties.map((p) => p.type),
    },
    {
      label: 'Bedrooms',
      values: properties.map((p) => `${p.bedrooms} bd`),
    },
    {
      label: 'Bathrooms',
      values: properties.map((p) => `${p.bathrooms} ba`),
    },
    {
      label: 'Area',
      values: properties.map((p) => (p.areaSqFt ? `${p.areaSqFt.toLocaleString()} sqft` : '—')),
    },
    {
      label: 'Location',
      values: properties.map((p) => `${p.address.city}, ${p.address.state}`),
    },
    {
      label: 'Status',
      values: properties.map((p) => p.status.replace(/_/g, ' ')),
    },
    {
      label: 'Amenities',
      values: properties.map((p) => (p.amenities?.length ? p.amenities.join(', ') : 'None listed')),
    },
  ];
}
