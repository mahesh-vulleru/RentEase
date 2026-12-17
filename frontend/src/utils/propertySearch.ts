import { Property, PropertyType } from '../types';

export type PropertySortOption = 'default' | 'price_asc' | 'price_desc' | 'bedrooms_desc';

export interface PropertySearchFilters {
  query: string;
  type: '' | PropertyType;
  bedrooms: string;
  minPrice: string;
  maxPrice: string;
  status: '' | 'available' | 'rented';
  sort: PropertySortOption;
}

export const DEFAULT_PROPERTY_FILTERS: PropertySearchFilters = {
  query: '',
  type: '',
  bedrooms: '',
  minPrice: '',
  maxPrice: '',
  status: '',
  sort: 'default',
};

export function buildPropertySearchQuery(filters: PropertySearchFilters): string {
  const params = new URLSearchParams();
  if (filters.query.trim()) params.set('search', filters.query.trim());
  if (filters.type) params.set('type', filters.type);
  if (filters.bedrooms) params.set('bedrooms', filters.bedrooms);
  if (filters.minPrice) params.set('minPrice', filters.minPrice);
  if (filters.maxPrice) params.set('maxPrice', filters.maxPrice);
  if (filters.status) params.set('status', filters.status);
  const qs = params.toString();
  return qs ? `/properties?${qs}` : '/properties';
}

export function filterAndSortProperties(
  properties: Property[],
  filters: PropertySearchFilters
): Property[] {
  const q = filters.query.trim().toLowerCase();
  const min = filters.minPrice ? Number(filters.minPrice) : null;
  const max = filters.maxPrice ? Number(filters.maxPrice) : null;
  const minBeds = filters.bedrooms ? Number(filters.bedrooms) : null;

  const filtered = properties.filter((p) => {
    if (q) {
      const hay = `${p.title} ${p.address.city} ${p.address.state} ${p.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.type && p.type !== filters.type) return false;
    if (filters.status && p.status !== filters.status) return false;
    if (minBeds !== null && p.bedrooms < minBeds) return false;
    const price = p.monthlyRent ?? p.price;
    if (min !== null && Number.isFinite(min) && price < min) return false;
    if (max !== null && Number.isFinite(max) && price > max) return false;
    return true;
  });

  if (filters.sort === 'price_asc') {
    return [...filtered].sort((a, b) => (a.monthlyRent ?? a.price) - (b.monthlyRent ?? b.price));
  }
  if (filters.sort === 'price_desc') {
    return [...filtered].sort((a, b) => (b.monthlyRent ?? b.price) - (a.monthlyRent ?? a.price));
  }
  if (filters.sort === 'bedrooms_desc') {
    return [...filtered].sort((a, b) => b.bedrooms - a.bedrooms);
  }
  return filtered;
}
