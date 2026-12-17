import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Calendar,
  CreditCard,
  FileText,
  Heart,
  Home,
  Plus,
  RefreshCw,
  Settings,
  UserCircle,
  Wrench,
  X,
} from 'lucide-react';
import { Property } from '../../types';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { TenantDocumentsCard } from '../../components/tenant/TenantDocumentsCard';
import { TenantLocalServicesCard } from '../../components/tenant/TenantLocalServicesCard';
import { TenantPreferencesCard } from '../../components/tenant/TenantPreferencesCard';
import { TenantReadinessCard } from '../../components/tenant/TenantReadinessCard';
import { TenantSupportCard } from '../../components/tenant/TenantSupportCard';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface TenantDashboardData {
  overview: {
    activeLeasesCount: number;
    activePropertyId?: string | null;
    activePropertyTitle: string | null;
    nextRentDueAmount: number;
    nextRentDueDate: string | null;
    totalPaidAmount?: number;
    pendingPaymentsCount?: number;
    overduePaymentsCount?: number;
    openMaintenanceCount: number;
    latestMaintenanceTitle: string | null;
    activeLeaseEndDate: string | null;
    applicationsCount: number;
    savedPropertiesCount: number;
    upcomingVisitsCount?: number;
  };
  activeLease?: {
    _id: string;
    startDate: string;
    endDate: string;
    monthlyRent: number;
    securityDeposit: number;
    status: string;
    renewalStatus?: string;
    renewalTermMonths?: number;
    property?: { _id?: string; title?: string };
  } | null;
  recentPayments: {
    _id: string;
    amount: number;
    dueDate: string;
    status: string;
    method?: string;
  }[];
  maintenanceRequests: {
    _id: string;
    title: string;
    priority: string;
    status: string;
  }[];
  recentApplications: {
    _id: string;
    status: string;
    moveInDate: string;
    property?: { _id?: string; title?: string };
  }[];
  savedPreview?: {
    _id: string;
    property?: {
      _id: string;
      title: string;
      price: number;
      status: string;
      address?: { city?: string; state?: string };
    };
  }[];
  upcomingVisits?: {
    _id: string;
    visitDate: string;
    timeSlot: string;
    status: string;
    property?: { _id?: string; title?: string; address?: { city?: string } };
  }[];
}

interface ActivityItem {
  id: string;
  category: 'payment' | 'application' | 'maintenance' | 'visit';
  severity: 'info' | 'warning' | 'success' | 'urgent';
  title: string;
  detail: string;
  link: string;
  timestamp: string;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

function formatMonthYear(iso?: string | null): string {
  if (!iso) return 'None';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'None';
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function TenantDashboard() {
  const { user, token } = useAuth();
  const [data, setData] = useState<TenantDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showMaintForm, setShowMaintForm] = useState(false);
  const [maintTitle, setMaintTitle] = useState('');
  const [maintDesc, setMaintDesc] = useState('');
  const [maintPriority, setMaintPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [submittingMaint, setSubmittingMaint] = useState(false);
  const [maintNotice, setMaintNotice] = useState('');

  const [showVisitForm, setShowVisitForm] = useState(false);
  const [visitProperties, setVisitProperties] = useState<Property[]>([]);
  const [visitPropertyId, setVisitPropertyId] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [visitTimeSlot, setVisitTimeSlot] = useState('10:00 AM');
  const [visitNotes, setVisitNotes] = useState('');
  const [submittingVisit, setSubmittingVisit] = useState(false);

  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [activityCategory, setActivityCategory] = useState<'all' | 'payment' | 'application' | 'maintenance' | 'visit'>('all');
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const [renewalTerm, setRenewalTerm] = useState<6 | 12 | 24>(12);
  const [renewalNote, setRenewalNote] = useState('');
  const [submittingLeaseAction, setSubmittingLeaseAction] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!token) {
      setLoading(false);
      setData({
        overview: {
          activeLeasesCount: 0,
          activePropertyId: null,
          activePropertyTitle: null,
          nextRentDueAmount: 0,
          nextRentDueDate: null,
          totalPaidAmount: 0,
          pendingPaymentsCount: 0,
          overduePaymentsCount: 0,
          openMaintenanceCount: 0,
          latestMaintenanceTitle: null,
          activeLeaseEndDate: null,
          applicationsCount: 0,
          savedPropertiesCount: 0,
          upcomingVisitsCount: 0,
        },
        recentPayments: [],
        maintenanceRequests: [],
        recentApplications: [],
        savedPreview: [],
        upcomingVisits: [],
      });
      return;
    }

    setLoading(true);
    setError('');
    try {
      const [res, actRes] = await Promise.all([
        apiFetch<TenantDashboardData>('/tenant/dashboard'),
        apiFetch<{ activity: ActivityItem[] }>('/tenant/activity').catch(() => ({ activity: [] })),
      ]);
      setData(res);
      setActivity(actRes.activity ?? []);
    } catch (err) {
      setError((err as Error).message || 'Unable to load tenant dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!showVisitForm || visitProperties.length > 0) return;
    apiFetch<{ properties: Property[] }>('/properties')
      .then((res) => {
        const available = (res.properties ?? []).filter((p) => p.status === 'available');
        setVisitProperties(available);
        if (available.length > 0) setVisitPropertyId(available[0]._id);
      })
      .catch(() => undefined);
  }, [showVisitForm, visitProperties.length]);

  const handleScheduleVisit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMaintNotice('');

    if (!visitPropertyId || !visitDate || !visitTimeSlot.trim()) {
      setError('Please select a property, date, and time slot for your visit.');
      return;
    }

    setSubmittingVisit(true);
    try {
      await apiFetch('/tenant/visits', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: visitPropertyId,
          visitDate,
          timeSlot: visitTimeSlot.trim(),
          notes: visitNotes.trim(),
        }),
      });
      setVisitNotes('');
      setShowVisitForm(false);
      setMaintNotice('Property visit request submitted.');
      await loadDashboard();
    } catch (err) {
      setError((err as Error).message || 'Unable to schedule property visit.');
    } finally {
      setSubmittingVisit(false);
    }
  };

  const handleCreateMaintenance = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMaintNotice('');

    if (maintTitle.trim().length < 3) {
      setError('Maintenance title must be at least 3 characters.');
      return;
    }
    if (maintDesc.trim().length < 5) {
      setError('Please describe the maintenance issue (at least 5 characters).');
      return;
    }

    setSubmittingMaint(true);
    try {
      await apiFetch('/tenant/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          ...(data?.overview.activePropertyId ? { propertyId: data.overview.activePropertyId } : {}),
          title: maintTitle.trim(),
          description: maintDesc.trim(),
          priority: maintPriority,
        }),
      });
      setMaintTitle('');
      setMaintDesc('');
      setShowMaintForm(false);
      setMaintNotice('Maintenance request submitted.');
      await loadDashboard();
    } catch (err) {
      setError((err as Error).message || 'Unable to submit maintenance request.');
    } finally {
      setSubmittingMaint(false);
    }
  };

  const handleLeaseAction = async (action: 'renew' | 'move_out') => {
    const leaseId = data?.activeLease?._id;
    if (!leaseId || !token) return;
    setError('');
    setMaintNotice('');
    setSubmittingLeaseAction(true);
    try {
      const res = await apiFetch<{ message: string }>(`/tenant/leases/${leaseId}/renewal-request`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          ...(action === 'renew' ? { termMonths: renewalTerm } : {}),
          ...(renewalNote.trim() ? { note: renewalNote.trim() } : {}),
        }),
      });
      setRenewalNote('');
      setMaintNotice(res.message);
      await loadDashboard();
    } catch (err) {
      setError((err as Error).message || 'Unable to submit lease request.');
    } finally {
      setSubmittingLeaseAction(false);
    }
  };

  const overview = data?.overview;
  const activeLease = data?.activeLease;
  const leaseProgress = (() => {
    if (!activeLease) return null;
    const start = new Date(activeLease.startDate).getTime();
    const end = new Date(activeLease.endDate).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    const now = Date.now();
    const pct = Math.min(100, Math.max(0, Math.round(((now - start) / (end - start)) * 100)));
    const daysRemaining = Math.max(0, Math.ceil((end - now) / 86_400_000));
    return { pct, daysRemaining };
  })();
  const visibleActivity = activity
    .filter((item) => !dismissedIds.includes(item.id))
    .filter((item) => activityCategory === 'all' || item.category === activityCategory);

  const severityStyles: Record<ActivityItem['severity'], string> = {
    urgent: 'border-rose-200 bg-rose-50/70 text-rose-800',
    warning: 'border-amber-200 bg-amber-50/70 text-amber-800',
    success: 'border-emerald-200 bg-emerald-50/70 text-emerald-800',
    info: 'border-slate-200 bg-slate-50 text-slate-700',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track your lease, rent payments, scheduled visits, applications, and maintenance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowVisitForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Calendar className="h-3.5 w-3.5" />
            Schedule Visit
          </button>
          <button
            type="button"
            onClick={() => setShowMaintForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Maintenance
          </button>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          to="/properties"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Home className="h-3.5 w-3.5 text-indigo-600" /> Browse Properties
        </Link>
        <Link
          to="/dashboard/tenant/saved"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Heart className="h-3.5 w-3.5 text-rose-500" /> Saved ({overview?.savedPropertiesCount ?? 0})
        </Link>
        <Link
          to="/dashboard/tenant/applications"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <FileText className="h-3.5 w-3.5 text-indigo-600" /> Applications ({overview?.applicationsCount ?? 0})
        </Link>
        <Link
          to="/dashboard/tenant/payments"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <CreditCard className="h-3.5 w-3.5 text-emerald-600" /> Leases & Payments
        </Link>
        <Link
          to="/dashboard/profile"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <UserCircle className="h-3.5 w-3.5 text-slate-500" /> Profile
        </Link>
        <Link
          to="/dashboard/tenant/settings"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Settings className="h-3.5 w-3.5 text-slate-500" /> Settings
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {maintNotice && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {maintNotice}
        </div>
      )}

      {showVisitForm && (
        <form
          onSubmit={handleScheduleVisit}
          className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm"
        >
          <h2 className="text-sm font-semibold text-slate-900">Schedule a Property Visit</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <select
              value={visitPropertyId}
              onChange={(e) => setVisitPropertyId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Select available property</option>
              {visitProperties.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.title}
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <select
              value={visitTimeSlot}
              onChange={(e) => setVisitTimeSlot(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="10:00 AM">10:00 AM</option>
              <option value="12:00 PM">12:00 PM</option>
              <option value="02:30 PM">02:30 PM</option>
              <option value="04:30 PM">04:30 PM</option>
            </select>
          </div>
          <input
            type="text"
            value={visitNotes}
            onChange={(e) => setVisitNotes(e.target.value)}
            placeholder="Optional notes for the agent or owner..."
            className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowVisitForm(false)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingVisit || !token}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submittingVisit ? 'Scheduling...' : 'Request Visit'}
            </button>
          </div>
        </form>
      )}

      {showMaintForm && (
        <form
          onSubmit={handleCreateMaintenance}
          className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm"
        >
          <h2 className="text-sm font-semibold text-slate-900">Submit Maintenance Request</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={maintTitle}
              onChange={(e) => setMaintTitle(e.target.value)}
              placeholder="Issue title (e.g. Leaking kitchen faucet)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none sm:col-span-2"
            />
            <select
              value={maintPriority}
              onChange={(e) => setMaintPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="low">Low Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="high">High Priority</option>
              <option value="urgent">Urgent Priority</option>
            </select>
          </div>
          <textarea
            rows={2}
            required
            value={maintDesc}
            onChange={(e) => setMaintDesc(e.target.value)}
            placeholder="Describe the location and details of the issue..."
            className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowMaintForm(false)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingMaint || !token}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submittingMaint ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      )}

      {loading && !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading tenant overview...
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Active Lease"
              value={overview?.activeLeasesCount ?? 0}
              subtitle={overview?.activePropertyTitle ?? 'No active lease'}
              icon={<Home className="h-5 w-5" />}
            />
            <StatCard
              title="Next Rent Due"
              value={`$${(overview?.nextRentDueAmount ?? 0).toLocaleString()}`}
              subtitle={
                overview?.nextRentDueDate
                  ? `Due ${formatDate(overview.nextRentDueDate)}`
                  : `$${(overview?.totalPaidAmount ?? 0).toLocaleString()} paid total`
              }
              icon={<CreditCard className="h-5 w-5" />}
            />
            <StatCard
              title="Open Requests"
              value={overview?.openMaintenanceCount ?? 0}
              subtitle={overview?.latestMaintenanceTitle ?? 'All maintenance resolved'}
              icon={<Wrench className="h-5 w-5" />}
            />
            <StatCard
              title="Lease & Visits"
              value={formatMonthYear(overview?.activeLeaseEndDate)}
              subtitle={`${overview?.upcomingVisitsCount ?? 0} upcoming visit(s)`}
              icon={<Calendar className="h-5 w-5" />}
            />
          </div>

          {activeLease && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">
                      Active Lease: {activeLease.property?.title ?? 'Current Residence'}
                    </h2>
                    {activeLease.renewalStatus && activeLease.renewalStatus !== 'none' && (
                      <StatusBadge status={activeLease.renewalStatus} />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDate(activeLease.startDate)} – {formatDate(activeLease.endDate)} · $
                    {activeLease.monthlyRent.toLocaleString()}/mo · Deposit: $
                    {activeLease.securityDeposit.toLocaleString()}
                  </p>
                </div>
                {leaseProgress && (
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                    {leaseProgress.daysRemaining} days remaining ({leaseProgress.pct}% elapsed)
                  </span>
                )}
              </div>

              {leaseProgress && (
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all"
                    style={{ width: `${leaseProgress.pct}%` }}
                  />
                </div>
              )}

              {(!activeLease.renewalStatus || activeLease.renewalStatus === 'none') && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  <select
                    value={renewalTerm}
                    onChange={(e) => setRenewalTerm(Number(e.target.value) as 6 | 12 | 24)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  >
                    <option value={6}>Renew 6 months</option>
                    <option value={12}>Renew 12 months</option>
                    <option value={24}>Renew 24 months</option>
                  </select>
                  <input
                    type="text"
                    value={renewalNote}
                    onChange={(e) => setRenewalNote(e.target.value)}
                    placeholder="Optional note for owner..."
                    className="min-w-[180px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={submittingLeaseAction}
                    onClick={() => void handleLeaseAction('renew')}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    Request Renewal
                  </button>
                  <button
                    type="button"
                    disabled={submittingLeaseAction}
                    onClick={() => void handleLeaseAction('move_out')}
                    className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                  >
                    Submit Move-Out Notice
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Recent Rent Payments</h2>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                    Paid: ${(overview?.totalPaidAmount ?? 0).toLocaleString()}
                  </span>
                  {(overview?.overduePaymentsCount ?? 0) > 0 && (
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                      {overview?.overduePaymentsCount} overdue
                    </span>
                  )}
                  <Link
                    to="/dashboard/tenant/payments"
                    className="font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    Receipts & Ledger
                  </Link>
                </div>
              </div>
              {data && data.recentPayments.length > 0 ? (
                <div className="mt-4 divide-y divide-slate-100 text-sm">
                  {data.recentPayments.map((p) => (
                    <div key={p._id} className="flex items-center justify-between py-3">
                      <div>
                        <p className="font-medium text-slate-800">{formatDate(p.dueDate)}</p>
                        <p className="text-xs capitalize text-slate-500">
                          {p.method ? p.method.replace('_', ' ') : 'Monthly Rent'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-slate-900">${p.amount.toLocaleString()}</span>
                        <StatusBadge status={p.status} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">No rent payments recorded yet.</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Maintenance Requests</h2>
              {data && data.maintenanceRequests.length > 0 ? (
                <div className="mt-4 divide-y divide-slate-100 text-sm">
                  {data.maintenanceRequests.map((req) => (
                    <div key={req._id} className="flex items-center justify-between py-3">
                      <div>
                        <p className="font-medium text-slate-800">{req.title}</p>
                        <p className="text-xs capitalize text-slate-500">Priority: {req.priority}</p>
                      </div>
                      <StatusBadge status={req.status} />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">No maintenance requests submitted yet.</p>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Upcoming Visits</h2>
                <Link to="/properties" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                  Explore
                </Link>
              </div>
              {data?.upcomingVisits && data.upcomingVisits.length > 0 ? (
                <div className="mt-4 divide-y divide-slate-100 text-sm">
                  {data.upcomingVisits.map((visit) => (
                    <div key={visit._id} className="flex items-center justify-between py-3">
                      <div>
                        <p className="font-medium text-slate-800">
                          {visit.property?.title ?? 'Property Tour'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDate(visit.visitDate)} · {visit.timeSlot}
                        </p>
                      </div>
                      <StatusBadge status={visit.status.toLowerCase()} />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">No upcoming property tours scheduled.</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Saved Properties</h2>
                <Link
                  to="/dashboard/tenant/saved"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  View all ({overview?.savedPropertiesCount ?? 0})
                </Link>
              </div>
              {data?.savedPreview && data.savedPreview.length > 0 ? (
                <div className="mt-4 divide-y divide-slate-100 text-sm">
                  {data.savedPreview.map((item) =>
                    item.property ? (
                      <Link
                        key={item._id}
                        to={`/properties/${item.property._id}`}
                        className="flex items-center justify-between py-3 hover:text-indigo-600"
                      >
                        <div>
                          <p className="font-medium text-slate-800">{item.property.title}</p>
                          <p className="text-xs text-slate-500">
                            {item.property.address?.city ?? 'Available listing'}
                          </p>
                        </div>
                        <span className="font-semibold text-indigo-600">
                          ${item.property.price.toLocaleString()}/mo
                        </span>
                      </Link>
                    ) : null
                  )}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">No saved properties yet.</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Rental Applications</h2>
                <Link
                  to="/dashboard/tenant/applications"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Manage
                </Link>
              </div>
              {data && data.recentApplications.length > 0 ? (
                <div className="mt-4 divide-y divide-slate-100 text-sm">
                  {data.recentApplications.map((app) => (
                    <div key={app._id} className="flex items-center justify-between py-3">
                      <div>
                        <p className="font-medium text-slate-800">{app.property?.title ?? 'Property'}</p>
                        <p className="text-xs text-slate-500">Move-in: {formatDate(app.moveInDate)}</p>
                      </div>
                      <StatusBadge status={app.status} />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  You have not submitted any rental applications yet.
                </p>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-semibold text-slate-900">Alerts & Activity Feed</h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'payment', 'application', 'maintenance', 'visit'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActivityCategory(cat)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize transition ${
                      activityCategory === cat
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {visibleActivity.length > 0 ? (
              <div className="mt-4 space-y-2">
                {visibleActivity.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${severityStyles[item.severity]}`}
                  >
                    <Link to={item.link} className="min-w-0 flex-1 hover:underline">
                      <p className="truncate font-medium">{item.title}</p>
                      <p className="text-xs opacity-80">
                        {item.detail} · {formatDate(item.timestamp)}
                      </p>
                    </Link>
                    <button
                      type="button"
                      aria-label="Dismiss notification"
                      onClick={() => setDismissedIds((prev) => [...prev, item.id])}
                      className="rounded p-1 opacity-60 hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No notifications or recent activity in this category.</p>
            )}
          </div>

          <TenantReadinessCard />
          <TenantPreferencesCard />
          <TenantDocumentsCard />
          <TenantSupportCard />
          <TenantLocalServicesCard />
        </>
      )}
    </div>
  );
}
