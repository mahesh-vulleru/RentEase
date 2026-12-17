import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Property } from '../../types';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PropertyCard } from '../../components/shared/PropertyCard';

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
  const [cityQuery, setCityQuery] = useState('');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    apiFetch<{ properties: Property[] }>('/properties')
      .then((res) => {
        if (res.properties?.length) setProperties(res.properties);
      })
      .catch(() => {
        // Keep sample properties when backend/DB is offline
      });
  }, []);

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

  const filtered = properties.filter((p) =>
    p.address.city.toLowerCase().includes(cityQuery.toLowerCase()) ||
    p.title.toLowerCase().includes(cityQuery.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Available Properties</h1>
          <p className="mt-1 text-sm text-slate-600">Explore verified rentals across all supported cities.</p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
            placeholder="Search by city or title..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {saveError && (
        <div role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {saveError}
        </div>
      )}

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((property) => (
          <PropertyCard
            key={property._id}
            property={property}
            isSaved={savedIds.has(property._id)}
            onToggleSave={canSave ? (id) => void handleToggleSave(id) : undefined}
          />
        ))}
      </div>
    </div>
  );
}
