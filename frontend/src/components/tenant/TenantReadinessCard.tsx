import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, ShieldPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
  link: string;
}

export function TenantReadinessCard() {
  const { token } = useAuth();
  const [score, setScore] = useState(0);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{
        score: number;
        checklist: ChecklistItem[];
        emergencyContact: { name?: string; relationship?: string; phone?: string };
      }>('/tenant/readiness');
      setScore(res.score);
      setChecklist(res.checklist);
      setName(res.emergencyContact?.name ?? '');
      setRelationship(res.emergencyContact?.relationship ?? '');
      setPhone(res.emergencyContact?.phone ?? '');
    } catch {
      // Silently ignore when offline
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
    if (name.trim().length < 2) {
      setError('Emergency contact name must be at least 2 characters.');
      return;
    }
    if (!/^[+\d\s()-]{7,20}$/.test(phone.trim())) {
      setError('Please enter a valid emergency phone number.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{ message: string }>('/tenant/readiness', {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim(),
          relationship: relationship.trim(),
          phone: phone.trim(),
        }),
      });
      setMessage(res.message);
      await load();
    } catch (err) {
      setError((err as Error).message || 'Unable to save emergency contact.');
    } finally {
      setSaving(false);
    }
  };

  if (!token) return null;

  return (
    <div id="emergency-contact" className="grid gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-2">
      <div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldPlus className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Rental Readiness Checklist</h2>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            {score}% ready
          </span>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${score}%` }} />
        </div>
        <ul className="mt-4 space-y-2 text-sm">
          {checklist.map((item) => (
            <li key={item.id} className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-700">
                {item.done ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-300" />
                )}
                {item.label}
              </span>
              {!item.done && item.link.startsWith('/') && (
                <Link to={item.link} className="text-xs font-semibold text-indigo-600 hover:underline">
                  Complete
                </Link>
              )}
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={handleSave} className="space-y-3 border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
        <h3 className="text-sm font-semibold text-slate-900">Emergency Contact</h3>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        {message && <p className="text-xs text-emerald-600">{message}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contact full name"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
            placeholder="Relationship (e.g. Parent)"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="flex gap-2">
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Emergency phone number"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
