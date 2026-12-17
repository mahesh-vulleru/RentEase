import { Property } from '../types';

export interface MappedPropertyPin {
  property: Property;
  lat: number;
  lng: number;
  xPercent: number;
  yPercent: number;
}

const CITY_FALLBACK_COORDS: Record<string, { lat: number; lng: number }> = {
  'san francisco': { lat: 37.7749, lng: -122.4194 },
  austin: { lat: 30.2672, lng: -97.7431 },
  seattle: { lat: 47.6062, lng: -122.3321 },
  'new york': { lat: 40.7128, lng: -74.006 },
  chicago: { lat: 41.8781, lng: -87.6298 },
};

export function resolvePropertyCoordinates(property: Property, index: number): { lat: number; lng: number } {
  if (
    typeof property.location?.lat === 'number' &&
    typeof property.location?.lng === 'number' &&
    Number.isFinite(property.location.lat) &&
    Number.isFinite(property.location.lng)
  ) {
    return { lat: property.location.lat, lng: property.location.lng };
  }
  const cityKey = property.address.city.trim().toLowerCase();
  const base = CITY_FALLBACK_COORDS[cityKey] ?? { lat: 37.0902, lng: -95.7129 };
  const offset = ((index % 5) - 2) * 0.12;
  return { lat: Number((base.lat + offset).toFixed(4)), lng: Number((base.lng + offset).toFixed(4)) };
}

export function buildMapPins(properties: Property[]): MappedPropertyPin[] {
  if (properties.length === 0) return [];
  const raw = properties.map((property, index) => ({
    property,
    ...resolvePropertyCoordinates(property, index),
  }));

  const lats = raw.map((r) => r.lat);
  const lngs = raw.map((r) => r.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latSpan = maxLat - minLat || 1;
  const lngSpan = maxLng - minLng || 1;

  return raw.map((r, i) => ({
    ...r,
    xPercent:
      raw.length === 1
        ? 50
        : Math.min(88, Math.max(12, Math.round(((r.lng - minLng) / lngSpan) * 76 + 12 + (i % 2) * 2))),
    yPercent:
      raw.length === 1
        ? 50
        : Math.min(85, Math.max(15, Math.round((1 - (r.lat - minLat) / latSpan) * 70 + 15))),
  }));
}
