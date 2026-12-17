import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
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
} from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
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
      const res = await apiFetch<TenantDashboardData>('/tenant/dashboard');
      setData(res);
    } catch (err) {
      setError((err as Error).message || 'Unable to load tenant dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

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

  const overview = data?.overview;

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
        </>
      )}
    </div>
  );
}
