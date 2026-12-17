import { FormEvent, useEffect, useState } from 'react';
import { PhoneCall, Plus, Trash2, Zap } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface ServiceContact {
  _id?: string;
  label: string;
  category: string;
  phone: string;
}

export function TenantLocalServicesCard() {
  const { token } = useAuth();
  const [city, setCity] = useState('Your Area');
  const [utilities, setUtilities] = useState<ServiceContact[]>([]);
  const [customContacts, setCustomContacts] = useState<ServiceContact[]>([]);
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('Internet');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{
        city: string;
        utilities: ServiceContact[];
        customContacts: ServiceContact[];
      }>('/tenant/local-services');
      setCity(res.city ?? 'Your Area');
      setUtilities(res.utilities ?? []);
      setCustomContacts(res.customContacts ?? []);
    } catch {
      // Ignore offline
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (label.trim().length < 2 || !/^[+\d\s()-]{3,25}$/.test(phone.trim())) {
      setError('Provide a valid service name and phone number.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/tenant/local-services', {
        method: 'POST',
        body: JSON.stringify({ label: label.trim(), category, phone: phone.trim() }),
      });
      setLabel('');
      setPhone('');
      await load();
    } catch (err) {
      setError((err as Error).message || 'Unable to save contact.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (contactId?: string) => {
    if (!contactId) return;
    try {
      await apiFetch(`/tenant/local-services/${contactId}`, { method: 'DELETE' });
      setCustomContacts((prev) => prev.filter((c) => c._id !== contactId));
    } catch {
      // Ignore error
    }
  };

  if (!token) return null;

  return (
    <div className="grid gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-2">
      <div>
        <div className="flex items-center gap-2">
          <Zap className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Local Utilities & Services ({city})
          </h2>
        </div>
        <div className="mt-3 divide-y divide-slate-100 text-sm">
          {utilities.map((u) => (
            <div key={u.label} className="flex items-center justify-between py-2">
              <div>
                <p className="font-medium text-slate-800">{u.label}</p>
                <p className="text-xs text-slate-500">{u.category}</p>
              </div>
              <a
                href={`tel:${u.phone}`}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
              >
                <PhoneCall className="h-3 w-3" /> {u.phone}
              </a>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
        <h3 className="text-sm font-semibold text-slate-900">Personal Utility & Service Contacts</h3>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        <form onSubmit={handleAdd} className="grid gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Provider name"
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category"
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
          />
          <div className="flex gap-1.5">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving}
              aria-label="Add contact"
              className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>

        {customContacts.length > 0 ? (
          <div className="divide-y divide-slate-100 text-xs">
            {customContacts.map((c) => (
              <div key={c._id ?? c.label} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-medium text-slate-800">{c.label}</span>{' '}
                  <span className="text-slate-400">({c.category})</span>
                </div>
                <div className="flex items-center gap-2">
                  <a href={`tel:${c.phone}`} className="font-medium text-indigo-600 hover:underline">
                    {c.phone}
                  </a>
                  <button
                    type="button"
                    aria-label="Delete contact"
                    onClick={() => void handleDelete(c._id)}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Save your ISP, cleaner, or locksmith contacts here.</p>
        )}
      </div>
    </div>
  );
}
