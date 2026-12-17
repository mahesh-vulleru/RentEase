import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Send, XCircle } from 'lucide-react';
import { Property } from '../../types';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/shared/StatusBadge';

interface ApplicationItem {
  _id: string;
  status: string;
  moveInDate: string;
  monthlyIncome?: number;
  occupants?: number;
  employmentStatus?: string;
  notes?: string;
  createdAt: string;
  property?: {
    _id: string;
    title: string;
    price: number;
    address?: { city?: string; state?: string };
  };
  owner?: { name?: string; email?: string };
}

export function TenantApplicationsPage() {
  const { token } = useAuth();
  const [searchParams] = useSearchParams();

  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [propertyId, setPropertyId] = useState(() => searchParams.get('propertyId') ?? '');
  const [moveInDate, setMoveInDate] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [occupants, setOccupants] = useState('1');
  const [employmentStatus, setEmploymentStatus] = useState('Full-time');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = useCallback(async () => {
    if (!token) {
      setApplications([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [appsRes, propsRes] = await Promise.all([
        apiFetch<{ applications: ApplicationItem[] }>('/tenant/applications'),
        apiFetch<{ properties: Property[] }>('/properties').catch(() => ({ properties: [] })),
      ]);
      setApplications(appsRes.applications ?? []);
      const availableProps = (propsRes.properties ?? []).filter((p) => p.status === 'available');
      setProperties(availableProps);
      if (!propertyId && availableProps.length > 0) {
        setPropertyId(availableProps[0]._id);
      }
    } catch (err) {
      setError((err as Error).message || 'Unable to load rental applications.');
    } finally {
      setLoading(false);
    }
  }, [token, propertyId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!propertyId) {
      setError('Please select an available property.');
      return;
    }
    if (!moveInDate) {
      setError('Please select a preferred move-in date.');
      return;
    }
    const incomeNum = Number(monthlyIncome);
    if (!Number.isFinite(incomeNum) || incomeNum <= 0) {
      setError('Please enter a valid positive monthly income.');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/tenant/applications', {
        method: 'POST',
        body: JSON.stringify({
          propertyId,
          moveInDate,
          monthlyIncome: incomeNum,
          occupants: Number(occupants) || 1,
          employmentStatus: employmentStatus.trim(),
          notes: notes.trim(),
        }),
      });
      setSuccess('Rental application submitted successfully.');
      setMonthlyIncome('');
      setNotes('');
      await loadData();
    } catch (err) {
      setError((err as Error).message || 'Unable to submit rental application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (applicationId: string) => {
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/tenant/applications/${applicationId}/withdraw`, { method: 'PATCH' });
      setSuccess('Application withdrawn.');
      setApplications((prev) =>
        prev.map((app) => (app._id === applicationId ? { ...app, status: 'withdrawn' } : app))
      );
    } catch (err) {
      setError((err as Error).message || 'Unable to withdraw application.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Rental Applications</h1>
          <p className="mt-1 text-sm text-slate-600">
            Submit new rental applications and track owner review status.
          </p>
        </div>
        <Link
          to="/properties"
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Browse Listings
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
        >
          {success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Apply for a Property</h2>
          <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
            <div>
              <label htmlFor="app-property" className="block text-sm font-medium text-slate-700">
                Property
              </label>
              <select
                id="app-property"
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Select an available property</option>
                {properties.map((prop) => (
                  <option key={prop._id} value={prop._id}>
                    {prop.title} (${prop.price.toLocaleString()}/mo)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="app-move-in" className="block text-sm font-medium text-slate-700">
                  Move-in Date
                </label>
                <input
                  id="app-move-in"
                  type="date"
                  required
                  value={moveInDate}
                  onChange={(e) => setMoveInDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="app-income" className="block text-sm font-medium text-slate-700">
                  Monthly Income ($)
                </label>
                <input
                  id="app-income"
                  type="number"
                  min={1}
                  required
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(e.target.value)}
                  placeholder="6500"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="app-occupants" className="block text-sm font-medium text-slate-700">
                  Occupants
                </label>
                <input
                  id="app-occupants"
                  type="number"
                  min={1}
                  max={20}
                  value={occupants}
                  onChange={(e) => setOccupants(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="app-employment" className="block text-sm font-medium text-slate-700">
                  Employment Status
                </label>
                <input
                  id="app-employment"
                  type="text"
                  value={employmentStatus}
                  onChange={(e) => setEmploymentStatus(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="app-notes" className="block text-sm font-medium text-slate-700">
                Additional Notes
              </label>
              <textarea
                id="app-notes"
                rows={3}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share lease preferences, pets, or employer references..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !token}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3">
          <h2 className="text-base font-semibold text-slate-900">Application History</h2>
          {loading ? (
            <p className="mt-6 text-sm text-slate-500">Loading your applications...</p>
          ) : applications.length === 0 ? (
            <div className="py-12 text-center">
              <FileText className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-800">No applications submitted yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Use the form on the left to submit your first rental application.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {applications.map((app) => (
                <div key={app._id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-slate-900">
                        {app.property?.title ?? 'Property'}
                      </p>
                      <StatusBadge status={app.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Move-in: {new Date(app.moveInDate).toLocaleDateString()} · Income: $
                      {(app.monthlyIncome ?? 0).toLocaleString()}/mo · Occupants: {app.occupants ?? 1}
                    </p>
                    {app.owner?.name && (
                      <p className="mt-0.5 text-xs text-slate-400">Owner: {app.owner.name}</p>
                    )}
                  </div>

                  {(app.status === 'submitted' || app.status === 'under_review') && (
                    <button
                      type="button"
                      onClick={() => void handleWithdraw(app._id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Withdraw
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
