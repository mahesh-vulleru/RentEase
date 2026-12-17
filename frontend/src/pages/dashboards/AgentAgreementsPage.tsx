import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  FileText,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { apiFetch } from '../../services/api';

type AgreementStatus = 'Draft' | 'Pending' | 'Active' | 'Expired' | 'Terminated';

interface Agreement {
  _id: string;
  property?: { _id: string; title: string; address?: { city?: string; street?: string } };
  tenantName: string;
  tenantEmail: string;
  tenantPhone?: string;
  monthlyRent: number;
  securityDeposit: number;
  startDate: string;
  endDate: string;
  status: AgreementStatus;
  documentRef?: { fileName?: string; url?: string };
  notes?: string;
}

interface AgreementsResponse {
  agreements: Agreement[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

const AGREEMENT_STATUSES: AgreementStatus[] = ['Draft', 'Pending', 'Active', 'Expired', 'Terminated'];
const currencyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function AgentAgreementsPage() {
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedAgreement, setSelectedAgreement] = useState<Agreement | null>(null);
  const [editingAgreement, setEditingAgreement] = useState<Agreement | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    property: '',
    tenantName: '',
    tenantEmail: '',
    tenantPhone: '',
    monthlyRent: '',
    securityDeposit: '',
    startDate: '',
    endDate: '',
    status: 'Draft' as AgreementStatus,
    documentFileName: '',
    documentUrl: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchAgreements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10' });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);

      const res = await apiFetch<AgreementsResponse>(`/v1/agent/agreements?${params.toString()}`);
      setAgreements(res.agreements);
      setTotalPages(res.pagination.totalPages);
      setTotal(res.pagination.total);
    } catch (err) {
      setError((err as Error).message || 'Failed to load rental agreements');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    fetchAgreements();
  }, [fetchAgreements]);

  const openCreate = () => {
    setEditingAgreement(null);
    setForm({
      property: '',
      tenantName: '',
      tenantEmail: '',
      tenantPhone: '',
      monthlyRent: '',
      securityDeposit: '',
      startDate: '',
      endDate: '',
      status: 'Draft',
      documentFileName: '',
      documentUrl: '',
      notes: '',
    });
    setFormError('');
    setShowForm(true);
  };

  const openEdit = (ag: Agreement) => {
    setEditingAgreement(ag);
    setForm({
      property: ag.property?._id || '',
      tenantName: ag.tenantName,
      tenantEmail: ag.tenantEmail,
      tenantPhone: ag.tenantPhone || '',
      monthlyRent: String(ag.monthlyRent),
      securityDeposit: String(ag.securityDeposit),
      startDate: ag.startDate.slice(0, 10),
      endDate: ag.endDate.slice(0, 10),
      status: ag.status,
      documentFileName: ag.documentRef?.fileName || '',
      documentUrl: ag.documentRef?.url || '',
      notes: ag.notes || '',
    });
    setFormError('');
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const documentRef =
        form.documentFileName || form.documentUrl
          ? { fileName: form.documentFileName || undefined, url: form.documentUrl || undefined }
          : undefined;

      if (editingAgreement) {
        await apiFetch(`/v1/agent/agreements/${editingAgreement._id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            monthlyRent: Number(form.monthlyRent),
            securityDeposit: Number(form.securityDeposit),
            status: form.status,
            documentRef,
            notes: form.notes,
          }),
        });
      } else {
        await apiFetch('/v1/agent/agreements', {
          method: 'POST',
          body: JSON.stringify({
            property: form.property,
            tenantName: form.tenantName,
            tenantEmail: form.tenantEmail,
            tenantPhone: form.tenantPhone || undefined,
            monthlyRent: Number(form.monthlyRent),
            securityDeposit: Number(form.securityDeposit),
            startDate: form.startDate,
            endDate: form.endDate,
            status: form.status,
            documentRef,
            notes: form.notes || undefined,
          }),
        });
      }
      setShowForm(false);
      fetchAgreements();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Rental Agreements</h1>
          <p className="mt-1 text-sm text-slate-600">{total} rental agreement records</p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> New Agreement
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search tenant name or email..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          {AGREEMENT_STATUSES.map((s) => (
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
            <span>Unable to load rental agreements</span>
          </div>
          <p className="mt-1 text-sm text-rose-700">{error}</p>
          <button
            onClick={fetchAgreements}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      ) : agreements.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">No rental agreements found</h2>
          <p className="mt-1 text-sm text-slate-500">Create a new agreement record or adjust your filters.</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Rent / Deposit</th>
                  <th className="px-4 py-3">Term</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {agreements.map((ag) => (
                  <tr key={ag._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{ag.tenantName}</p>
                      <p className="text-xs text-slate-500">{ag.tenantEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{ag.property?.title || 'Assigned Property'}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{currencyFmt.format(ag.monthlyRent)}/mo</p>
                      <p className="text-xs text-slate-500">Dep: {currencyFmt.format(ag.securityDeposit)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {dateFmt.format(new Date(ag.startDate))} – {dateFmt.format(new Date(ag.endDate))}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={ag.status.toLowerCase()} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setSelectedAgreement(ag)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => openEdit(ag)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                          title="Edit Agreement"
                        >
                          <Edit2 className="h-4 w-4" />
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

      {selectedAgreement && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h2 className="text-lg font-bold text-slate-900">Agreement Details</h2>
              <button onClick={() => setSelectedAgreement(null)} className="rounded p-1 text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 space-y-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Tenant</p>
                <p className="font-medium text-slate-900">{selectedAgreement.tenantName}</p>
                <p className="text-xs text-slate-500">{selectedAgreement.tenantEmail}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Property</p>
                <p className="text-slate-800">{selectedAgreement.property?.title || 'Assigned Property'}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-500">Monthly Rent</p>
                  <p className="font-semibold text-slate-900">{currencyFmt.format(selectedAgreement.monthlyRent)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Security Deposit</p>
                  <p className="font-semibold text-slate-900">{currencyFmt.format(selectedAgreement.securityDeposit)}</p>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Lease Term</p>
                <p className="text-slate-800">
                  {dateFmt.format(new Date(selectedAgreement.startDate))} – {dateFmt.format(new Date(selectedAgreement.endDate))}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <div className="mt-1"><StatusBadge status={selectedAgreement.status.toLowerCase()} /></div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Document Reference</p>
                <p className="text-slate-700">{selectedAgreement.documentRef?.fileName || selectedAgreement.documentRef?.url || 'None'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Notes</p>
                <p className="text-slate-700">{selectedAgreement.notes || 'No notes'}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingAgreement ? 'Edit Rental Agreement' : 'New Rental Agreement'}
              </h2>
              <button onClick={() => setShowForm(false)} className="rounded p-1 text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            {formError && <div className="mt-3 rounded bg-rose-50 p-2.5 text-xs text-rose-700">{formError}</div>}
            <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-sm">
              {!editingAgreement && (
                <>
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
                      <label className="block text-xs font-medium text-slate-700">Start Date *</label>
                      <input
                        type="date"
                        required
                        value={form.startDate}
                        onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">End Date *</label>
                      <input
                        type="date"
                        required
                        value={form.endDate}
                        onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                  </div>
                </>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Monthly Rent *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.monthlyRent}
                    onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Deposit *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.securityDeposit}
                    onChange={(e) => setForm({ ...form, securityDeposit: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as AgreementStatus })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {AGREEMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Document Name</label>
                  <input
                    value={form.documentFileName}
                    onChange={(e) => setForm({ ...form, documentFileName: e.target.value })}
                    placeholder="lease-agreement.pdf"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Document URL</label>
                  <input
                    value={form.documentUrl}
                    onChange={(e) => setForm({ ...form, documentUrl: e.target.value })}
                    placeholder="/uploads/lease.pdf"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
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
                  {saving ? 'Saving...' : editingAgreement ? 'Save Changes' : 'Create Agreement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
