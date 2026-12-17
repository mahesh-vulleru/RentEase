import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, FileText, Home, RefreshCw, Wrench } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface TenantDashboardData {
  overview: {
    activeLeasesCount: number;
    activePropertyTitle: string | null;
    nextRentDueAmount: number;
    nextRentDueDate: string | null;
    openMaintenanceCount: number;
    latestMaintenanceTitle: string | null;
    activeLeaseEndDate: string | null;
    applicationsCount: number;
    savedPropertiesCount: number;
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
  const { token } = useAuth();
  const [data, setData] = useState<TenantDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!token) {
      setLoading(false);
      setData({
        overview: {
          activeLeasesCount: 0,
          activePropertyTitle: null,
          nextRentDueAmount: 0,
          nextRentDueDate: null,
          openMaintenanceCount: 0,
          latestMaintenanceTitle: null,
          activeLeaseEndDate: null,
          applicationsCount: 0,
          savedPropertiesCount: 0,
        },
        recentPayments: [],
        maintenanceRequests: [],
        recentApplications: [],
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

  const overview = data?.overview;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tenant Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your lease, rent payments, applications, and maintenance requests.
          </p>
        </div>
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

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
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
                  : 'No upcoming payment due'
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
              title="Lease Ends"
              value={formatMonthYear(overview?.activeLeaseEndDate)}
              subtitle={`${overview?.applicationsCount ?? 0} application(s) submitted`}
              icon={<FileText className="h-5 w-5" />}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Recent Rent Payments</h2>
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

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Recent Rental Applications</h2>
              <Link to="/properties" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                Browse Properties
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
        </>
      )}
    </div>
  );
}
