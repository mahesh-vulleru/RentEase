import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { apiFetch } from '../../services/api';

type VisitStatus = 'Pending' | 'Confirmed' | 'Cancelled' | 'Completed';

interface Visit {
  _id: string;
  property?: { _id: string; title: string; address?: { city?: string; street?: string }; price?: number };
  tenantName: string;
  tenantEmail: string;
  tenantPhone?: string;
  visitDate: string;
  timeSlot: string;
  status: VisitStatus;
  notes?: string;
  history?: Array<{ status: VisitStatus; changedAt: string; note?: string }>;
}

interface VisitsResponse {
  visits: Visit[];
  availableTimeSlots: string[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

const VISIT_STATUSES: VisitStatus[] = ['Pending', 'Confirmed', 'Cancelled', 'Completed'];
const DEFAULT_SLOTS = ['09:00 AM', '10:30 AM', '01:00 PM', '03:00 PM', '05:00 PM'];
const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function AgentVisitsPage() {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [slots, setSlots] = useState<string[]>(DEFAULT_SLOTS);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    property: '',
    tenantName: '',
    tenantEmail: '',
    tenantPhone: '',
    visitDate: '',
    timeSlot: DEFAULT_SLOTS[0],
    status: 'Pending' as VisitStatus,
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchVisits = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10' });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (dateFilter) params.set('date', dateFilter);

      const res = await apiFetch<VisitsResponse>(`/v1/agent/visits?${params.toString()}`);
      setVisits(res.visits);
      if (res.availableTimeSlots?.length) setSlots(res.availableTimeSlots);
      setTotalPages(res.pagination.totalPages);
      setTotal(res.pagination.total);
    } catch (err) {
      setError((err as Error).message || 'Failed to load visits');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, dateFilter]);

  useEffect(() => {
    fetchVisits();
  }, [fetchVisits]);

  const handleSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      await apiFetch('/v1/agent/visits', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowForm(false);
      setForm({
        property: '',
        tenantName: '',
        tenantEmail: '',
        tenantPhone: '',
        visitDate: '',
        timeSlot: slots[0] || DEFAULT_SLOTS[0],
        status: 'Pending',
        notes: '',
      });
      fetchVisits();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (visitId: string, nextStatus: VisitStatus) => {
    try {
      await apiFetch(`/v1/agent/visits/${visitId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      fetchVisits();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Property Visit Schedule</h1>
          <p className="mt-1 text-sm text-slate-600">{total} scheduled property visits</p>
        </div>
        <button
          onClick={() => {
            setFormError('');
            setShowForm(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> Schedule Visit
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search tenant or slot..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => {
            setPage(1);
            setDateFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          {VISIT_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-5 w-5" />
            <span>Unable to load visit schedule</span>
          </div>
          <p className="mt-1 text-sm text-rose-700">{error}</p>
          <button
            onClick={fetchVisits}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      ) : visits.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <Calendar className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">No visits scheduled</h2>
          <p className="mt-1 text-sm text-slate-500">Schedule a new property visit or adjust your filters.</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Date &amp; Slot</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visits.map((visit) => (
                  <tr key={visit._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{visit.tenantName}</p>
                      <p className="text-xs text-slate-500">{visit.tenantEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{visit.property?.title || 'Assigned Property'}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {dateFmt.format(new Date(visit.visitDate))}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                        <Clock className="h-3 w-3" /> {visit.timeSlot}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={visit.status.toLowerCase()} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <select
                          value={visit.status}
                          onChange={(e) => handleStatusChange(visit._id, e.target.value as VisitStatus)}
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          {VISIT_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                        <button
                          onClick={() => setSelectedVisit(visit)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-slate-500">Page {page} of {totalPages}</p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-50"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      {selectedVisit && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h2 className="text-lg font-bold text-slate-900">Visit Details</h2>
              <button onClick={() => setSelectedVisit(null)} className="rounded p-1 text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 space-y-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Tenant</p>
                <p className="font-medium text-slate-900">{selectedVisit.tenantName}</p>
                <p className="text-xs text-slate-500">{selectedVisit.tenantEmail}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Property</p>
                <p className="text-slate-800">{selectedVisit.property?.title || 'Assigned Property'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Date &amp; Time Slot</p>
                <p className="text-slate-800">
                  {dateFmt.format(new Date(selectedVisit.visitDate))} • {selectedVisit.timeSlot}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <div className="mt-1"><StatusBadge status={selectedVisit.status.toLowerCase()} /></div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Notes</p>
                <p className="text-slate-700">{selectedVisit.notes || 'No notes'}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">Schedule Property Visit</h2>
              <button onClick={() => setShowForm(false)} className="rounded p-1 text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            {formError && <div className="mt-3 rounded bg-rose-50 p-2.5 text-xs text-rose-700">{formError}</div>}
            <form onSubmit={handleSchedule} className="mt-4 space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700">Property ID *</label>
                <input
                  required
                  value={form.property}
                  onChange={(e) => setForm({ ...form, property: e.target.value })}
                  placeholder="Assigned property ObjectId"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tenant Name *</label>
                  <input
                    required
                    value={form.tenantName}
                    onChange={(e) => setForm({ ...form, tenantName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tenant Email *</label>
                  <input
                    type="email"
                    required
                    value={form.tenantEmail}
                    onChange={(e) => setForm({ ...form, tenantEmail: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Visit Date *</label>
                  <input
                    type="date"
                    required
                    value={form.visitDate}
                    onChange={(e) => setForm({ ...form, visitDate: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Time Slot *</label>
                  <select
                    value={form.timeSlot}
                    onChange={(e) => setForm({ ...form, timeSlot: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {slots.map((slot) => (
                      <option key={slot} value={slot}>{slot}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? 'Scheduling...' : 'Schedule Visit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
