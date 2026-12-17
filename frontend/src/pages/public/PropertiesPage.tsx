import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, Map, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { Property } from '../../types';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PropertyCard } from '../../components/shared/PropertyCard';
import { PropertyComparisonDrawer } from '../../components/shared/PropertyComparisonDrawer';
import { PropertyMapExplorer } from '../../components/shared/PropertyMapExplorer';
import { toggleCompareProperty } from '../../utils/propertyComparison';
import {
  buildPropertySearchQuery,
  DEFAULT_PROPERTY_FILTERS,
  filterAndSortProperties,
  PropertySearchFilters,
  PropertySortOption,
} from '../../utils/propertySearch';

const sampleProperties: Property[] = [
  {
    _id: 'sample-1',
    title: 'Skyline Loft Apartment',
    description: 'Bright 2-bedroom loft in downtown with floor-to-ceiling windows.',
    address: { street: '120 Market St', city: 'San Francisco', state: 'CA', zipCode: '94105', country: 'USA' },
    price: 3400,
    type: 'apartment',
    bedrooms: 2,
    bathrooms: 2,
    areaSqFt: 1180,
    status: 'available',
    amenities: ['Gym', 'Parking', 'In-unit Laundry'],
    images: [],
  },
  {
    _id: 'sample-2',
    title: 'Maple Grove Townhouse',
    description: 'Spacious family townhouse near parks and transit.',
    address: { street: '45 Maple Ave', city: 'Austin', state: 'TX', zipCode: '78701', country: 'USA' },
    price: 2750,
    type: 'house',
    bedrooms: 3,
    bathrooms: 2.5,
    areaSqFt: 1650,
    status: 'available',
    amenities: ['Backyard', 'Garage', 'Pet Friendly'],
    images: [],
  },
];

export function PropertiesPage() {
  const { user, token } = useAuth();
  const [properties, setProperties] = useState<Property[]>(sampleProperties);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState<PropertySearchFilters>(DEFAULT_PROPERTY_FILTERS);
  const [compared, setCompared] = useState<Property[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const [loading, setLoading] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const endpoint = buildPropertySearchQuery(filters);
    apiFetch<{ properties: Property[] }>(endpoint)
      .then((res) => {
        if (active && Array.isArray(res.properties)) {
          setProperties(res.properties.length > 0 ? res.properties : []);
        }
      })
      .catch(() => {
        if (active) setProperties(sampleProperties);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters.query, filters.type, filters.bedrooms, filters.minPrice, filters.maxPrice, filters.status]);

  useEffect(() => {
    if (!token || !user || (user.role !== 'tenant' && user.role !== 'admin')) {
      setSavedIds(new Set());
      return;
    }
    apiFetch<{ savedProperties: { property: Property }[] }>('/tenant/saved-properties')
      .then((res) => {
        setSavedIds(new Set((res.savedProperties ?? []).map((item) => item.property._id)));
      })
      .catch(() => undefined);
  }, [token, user]);

  const handleToggleSave = async (propertyId: string) => {
    setSaveError('');
    const alreadySaved = savedIds.has(propertyId);
    try {
      if (alreadySaved) {
        await apiFetch(`/tenant/saved-properties/${propertyId}`, { method: 'DELETE' });
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(propertyId);
          return next;
        });
      } else {
        await apiFetch('/tenant/saved-properties', {
          method: 'POST',
          body: JSON.stringify({ propertyId }),
        });
        setSavedIds((prev) => new Set(prev).add(propertyId));
      }
    } catch (err) {
      setSaveError((err as Error).message || 'Unable to update saved properties.');
    }
  };

  const canSave = Boolean(token && user && (user.role === 'tenant' || user.role === 'admin'));
  const filtered = useMemo(() => filterAndSortProperties(properties, filters), [properties, filters]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Available Properties</h1>
          <p className="mt-1 text-sm text-slate-600">
            Search and filter verified rentals by city, price, bedrooms, and property type.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-slate-500">
            {loading ? 'Searching...' : `${filtered.length} listing(s) shown`}
          </span>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                viewMode === 'grid' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                viewMode === 'map' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Map className="h-3.5 w-3.5" /> Map
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <SlidersHorizontal className="h-3.5 w-3.5" /> Search & Filters
          </span>
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_PROPERTY_FILTERS)}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
              placeholder="City, title, or keyword..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Property type"
            value={filters.type}
            onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value as PropertySearchFilters['type'] }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Types</option>
            <option value="apartment">Apartment</option>
            <option value="house">House</option>
            <option value="villa">Villa</option>
            <option value="studio">Studio</option>
            <option value="commercial">Commercial</option>
          </select>

          <select
            aria-label="Minimum bedrooms"
            value={filters.bedrooms}
            onChange={(e) => setFilters((f) => ({ ...f, bedrooms: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Any Beds</option>
            <option value="1">1+ Beds</option>
            <option value="2">2+ Beds</option>
            <option value="3">3+ Beds</option>
            <option value="4">4+ Beds</option>
          </select>

          <input
            type="number"
            min={0}
            value={filters.minPrice}
            onChange={(e) => setFilters((f) => ({ ...f, minPrice: e.target.value }))}
            placeholder="Min $"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />

          <input
            type="number"
            min={0}
            value={filters.maxPrice}
            onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value }))}
            placeholder="Max $"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />

          <select
            aria-label="Sort properties"
            value={filters.sort}
            onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as PropertySortOption }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="default">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="bedrooms_desc">Most Bedrooms</option>
          </select>
        </div>
      </div>

      {saveError && (
        <div role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {saveError}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-800">No properties match your filters.</p>
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_PROPERTY_FILTERS)}
            className="mt-3 rounded-lg bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            Clear Filters
          </button>
        </div>
      ) : viewMode === 'map' ? (
        <PropertyMapExplorer properties={filtered} />
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((property) => (
            <PropertyCard
              key={property._id}
              property={property}
              isSaved={savedIds.has(property._id)}
              onToggleSave={canSave ? (id) => void handleToggleSave(id) : undefined}
              isCompared={compared.some((c) => c._id === property._id)}
              onToggleCompare={(prop) => {
                const { next, limitReached } = toggleCompareProperty(compared, prop);
                if (limitReached) {
                  setSaveError('You can compare up to 3 properties at a time.');
                  return;
                }
                setSaveError('');
                setCompared(next);
              }}
            />
          ))}
        </div>
      )}

      <PropertyComparisonDrawer
        selected={compared}
        onRemove={(id) => setCompared((prev) => prev.filter((p) => p._id !== id))}
        onClear={() => setCompared([])}
      />
    </div>
  );
}
