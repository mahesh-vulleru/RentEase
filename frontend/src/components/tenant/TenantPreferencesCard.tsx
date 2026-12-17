import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface MatchedHome {
  _id: string;
  title: string;
  price: number;
  bedrooms: number;
  bathrooms: number;
  address?: { city?: string; state?: string };
}

export function TenantPreferencesCard() {
  const { token } = useAuth();
  const [city, setCity] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [minBedrooms, setMinBedrooms] = useState('1');
  const [petFriendly, setPetFriendly] = useState(false);
  const [matches, setMatches] = useState<MatchedHome[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{
        housingPreferences: {
          preferredCity: string;
          maxBudget: number;
          minBedrooms: number;
          petFriendly: boolean;
        };
        matches: MatchedHome[];
      }>('/tenant/preferences');
      setCity(res.housingPreferences.preferredCity ?? '');
      setMaxBudget(res.housingPreferences.maxBudget ? String(res.housingPreferences.maxBudget) : '');
      setMinBedrooms(String(res.housingPreferences.minBedrooms ?? 1));
      setPetFriendly(Boolean(res.housingPreferences.petFriendly));
      setMatches(res.matches ?? []);
    } catch {
      // Silently ignore offline
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const budgetVal = maxBudget ? Number(maxBudget) : 0;
    if (!Number.isFinite(budgetVal) || budgetVal < 0) {
      setError('Max budget must be 0 or greater.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{ message: string }>('/tenant/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          preferredCity: city.trim(),
          maxBudget: budgetVal,
          minBedrooms: Number(minBedrooms) || 1,
          petFriendly,
        }),
      });
      setMessage(res.message);
      await load();
    } catch (err) {
      setError((err as Error).message || 'Unable to save housing preferences.');
    } finally {
      setSaving(false);
    }
  };

  if (!token) return null;

  return (
    <div className="grid gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-2">
      <form onSubmit={handleSave} className="space-y-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">Housing Preferences</h2>
        </div>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        {message && <p className="text-xs text-emerald-600">{message}</p>}
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Preferred city"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="number"
            min={0}
            value={maxBudget}
            onChange={(e) => setMaxBudget(e.target.value)}
            placeholder="Max rent ($)"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="number"
            min={0}
            max={20}
            value={minBedrooms}
            onChange={(e) => setMinBedrooms(e.target.value)}
            placeholder="Min beds"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={petFriendly}
              onChange={(e) => setPetFriendly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Pet friendly preferred
          </label>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      <div className="border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Matched Available Homes</h3>
          <Link to="/properties" className="text-xs font-semibold text-indigo-600 hover:underline">
            View all
          </Link>
        </div>
        {matches.length > 0 ? (
          <div className="mt-3 divide-y divide-slate-100 text-sm">
            {matches.map((m) => (
              <Link
                key={m._id}
                to={`/properties/${m._id}`}
                className="flex items-center justify-between py-2 hover:text-indigo-600"
              >
                <div>
                  <p className="font-medium text-slate-800">{m.title}</p>
                  <p className="text-xs text-slate-500">
                    {m.address?.city ?? 'City'} · {m.bedrooms} bd / {m.bathrooms} ba
                  </p>
                </div>
                <span className="font-semibold text-indigo-600">${m.price.toLocaleString()}/mo</span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">No matching listings found for current filters.</p>
        )}
      </div>
    </div>
  );
}
