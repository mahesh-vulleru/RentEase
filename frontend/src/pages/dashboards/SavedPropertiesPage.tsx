import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Heart, Trash2 } from 'lucide-react';
import { Property } from '../../types';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PropertyCard } from '../../components/shared/PropertyCard';

interface SavedPropertyItem {
  _id: string;
  savedAt: string;
  property: Property;
}

interface RecentlyViewedItem {
  viewedAt: string;
  property: Property;
}

export function SavedPropertiesPage() {
  const { token } = useAuth();
  const [items, setItems] = useState<SavedPropertyItem[]>([]);
  const [recentItems, setRecentItems] = useState<RecentlyViewedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSaved = useCallback(async () => {
    if (!token) {
      setItems([]);
      setRecentItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [res, recentRes] = await Promise.all([
        apiFetch<{ savedProperties: SavedPropertyItem[] }>('/tenant/saved-properties'),
        apiFetch<{ recentlyViewed: RecentlyViewedItem[] }>('/tenant/recently-viewed').catch(() => ({
          recentlyViewed: [],
        })),
      ]);
      setItems(res.savedProperties ?? []);
      setRecentItems(recentRes.recentlyViewed ?? []);
    } catch (err) {
      setError((err as Error).message || 'Unable to load saved properties.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  const handleClearHistory = async () => {
    try {
      await apiFetch('/tenant/recently-viewed', { method: 'DELETE' });
      setRecentItems([]);
    } catch (err) {
      setError((err as Error).message || 'Unable to clear recently viewed history.');
    }
  };

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  const handleRemove = async (propertyId: string) => {
    setError('');
    try {
      await apiFetch(`/tenant/saved-properties/${propertyId}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((item) => item.property._id !== propertyId));
    } catch (err) {
      setError((err as Error).message || 'Unable to remove saved property.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Saved Properties</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review your favourite rentals and remove listings anytime.
          </p>
        </div>
        <Link
          to="/properties"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Browse Properties
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading saved properties...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Heart className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">No saved properties yet</h2>
          <p className="mt-1 text-sm text-slate-500">
            Click the heart icon on any listing to save it for later comparison.
          </p>
          <Link
            to="/properties"
            className="mt-4 inline-block rounded-lg bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            Explore Listings
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div key={item._id} className="space-y-2">
              <PropertyCard
                property={item.property}
                isSaved
                onToggleSave={(propertyId) => void handleRemove(propertyId)}
              />
              <button
                type="button"
                onClick={() => void handleRemove(item.property._id)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove from Saved
              </button>
            </div>
          ))}
        </div>
      )}

      {recentItems.length > 0 && (
        <div className="space-y-4 border-t border-slate-200 pt-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-indigo-600" />
              <h2 className="text-lg font-semibold text-slate-900">Recently Viewed Properties</h2>
            </div>
            <button
              type="button"
              onClick={() => void handleClearHistory()}
              className="text-xs font-medium text-slate-500 hover:text-rose-600"
            >
              Clear History
            </button>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {recentItems.map((item) => (
              <PropertyCard key={item.property._id} property={item.property} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
