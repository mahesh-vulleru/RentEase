import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Building2, CalendarCheck, CheckCircle2, Inbox, RefreshCw, Users } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface AgentDashboardData {
  agent: { id: string; name: string; email: string };
  summary: {
    assignedPropertyCount: number;
    activeLeadCount: number;
    upcomingVisitCount: number;
    pendingEnquiryCount: number;
    completedEnquiryCount?: number;
  };
  assignedProperties: Array<{
    _id: string;
    title: string;
    address: { city: string; state: string };
    price: number;
    type: string;
    status: string;
  }>;
  upcomingVisits: Array<{
    id: string;
    clientName: string;
    propertyTitle: string;
    scheduledAt: string;
    status: string;
  }>;
  recentActivity: Array<{
    id: string;
    title: string;
    actor: string;
    timestamp: string;
    status: string;
  }>;
  recentClientInteractions: Array<{
    id: string;
    clientName: string;
    clientEmail: string;
    propertyTitle: string;
    status: string;
    updatedAt: string;
  }>;
}

const currencyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const dateFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export function AgentDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<AgentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enquirySearch, setEnquirySearch] = useState('');
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState<'all' | 'pending' | 'active' | 'completed'>('all');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AgentDashboardData>('/v1/agent/dashboard');
      setData(res);
    } catch (err) {
      setError((err as Error).message || 'Failed to load agent dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <div className="flex items-center gap-2 font-semibold">
          <AlertCircle className="h-5 w-5" />
          <span>Unable to load Agent Dashboard</span>
        </div>
        <p className="mt-1 text-sm text-rose-700">{error}</p>
        <button
          onClick={fetchDashboard}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const summary = data?.summary ?? {
    assignedPropertyCount: 0,
    activeLeadCount: 0,
    upcomingVisitCount: 0,
    pendingEnquiryCount: 0,
    completedEnquiryCount: 0,
  };
  const agentName = data?.agent?.name || user?.name || 'Agent';
  const normalizedSearch = enquirySearch.trim().toLowerCase();
  const matchesStatusFilter = (status: string) => {
    const s = status.toLowerCase();
    if (enquiryStatusFilter === 'pending') return s === 'submitted' || s === 'pending';
    if (enquiryStatusFilter === 'active') return s === 'under_review' || s === 'active';
    if (enquiryStatusFilter === 'completed') return s === 'approved' || s === 'rejected' || s === 'completed';
    return true;
  };
  const filteredEnquiries = (data?.recentClientInteractions ?? [])
    .filter((enquiry) => {
      const matchesName = normalizedSearch
        ? enquiry.clientName.toLowerCase().includes(normalizedSearch)
        : true;
      return matchesName && matchesStatusFilter(enquiry.status);
    })
    .slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Welcome back, {agentName}</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your assigned properties, upcoming visits, and client enquiries.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchDashboard}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Assigned Properties"
          value={summary.assignedPropertyCount}
          subtitle="Active portfolio"
          icon={<Building2 className="h-5 w-5" />}
        />
        <StatCard
          title="Active Client Leads"
          value={summary.activeLeadCount}
          subtitle="Submitted & in review"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          title="Upcoming Visits"
          value={summary.upcomingVisitCount}
          subtitle="Scheduled viewings"
          icon={<CalendarCheck className="h-5 w-5" />}
        />
        <StatCard
          title="Pending Enquiries"
          value={summary.pendingEnquiryCount}
          subtitle="Awaiting response"
          icon={<Inbox className="h-5 w-5" />}
        />
        <StatCard
          title="Completed Enquiries"
          value={summary.completedEnquiryCount ?? 0}
          subtitle="Approved & closed"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">Recent Enquiries</h2>
          {Boolean(data?.recentClientInteractions?.length) && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={enquiryStatusFilter}
                onChange={(e) =>
                  setEnquiryStatusFilter(e.target.value as 'all' | 'pending' | 'active' | 'completed')
                }
                aria-label="Filter enquiries by status"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
              </select>
              <input
                type="search"
                value={enquirySearch}
                onChange={(e) => setEnquirySearch(e.target.value)}
                placeholder="Search by customer name..."
                aria-label="Search enquiries by customer name"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 sm:w-64"
              />
            </div>
          )}
        </div>
        {!data?.recentClientInteractions?.length ? (
          <p className="mt-4 text-sm text-slate-500">No recent enquiries assigned yet.</p>
        ) : filteredEnquiries.length > 0 ? (
          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {filteredEnquiries.map((enquiry) => (
              <div key={enquiry.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium text-slate-900">{enquiry.propertyTitle}</p>
                  <p className="text-xs text-slate-500">
                    {enquiry.clientName}
                    {enquiry.updatedAt ? ` • ${dateFmt.format(new Date(enquiry.updatedAt))}` : ''}
                  </p>
                </div>
                <StatusBadge status={enquiry.status} />
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500">No matching enquiries</p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Upcoming Visit Schedule</h2>
          {data?.upcomingVisits.length ? (
            <div className="mt-4 divide-y divide-slate-100 text-sm">
              {data.upcomingVisits.map((visit) => (
                <div key={visit.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-medium text-slate-900">{visit.clientName}</p>
                    <p className="text-xs text-slate-500">
                      {visit.propertyTitle} • {dateFmt.format(new Date(visit.scheduledAt))}
                    </p>
                  </div>
                  <StatusBadge status={visit.status} />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No upcoming property visits scheduled.</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Recent Activity</h2>
          {data?.recentActivity.length ? (
            <div className="mt-4 divide-y divide-slate-100 text-sm">
              {data.recentActivity.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-medium text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-500">
                      {item.actor} • {dateFmt.format(new Date(item.timestamp))}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No recent activity recorded yet.</p>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Assigned Properties Preview</h2>
          {data?.assignedProperties.length ? (
            <div className="mt-4 divide-y divide-slate-100 text-sm">
              {data.assignedProperties.map((prop) => (
                <div key={prop._id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-medium text-slate-900">{prop.title}</p>
                    <p className="text-xs text-slate-500">
                      {prop.address.city}, {prop.address.state} • {currencyFmt.format(prop.price)}/mo
                    </p>
                  </div>
                  <StatusBadge status={prop.status} />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No properties assigned to you yet.</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Recent Client Interactions</h2>
          {data?.recentClientInteractions.length ? (
            <div className="mt-4 divide-y divide-slate-100 text-sm">
              {data.recentClientInteractions.map((interaction) => (
                <div key={interaction.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-medium text-slate-900">{interaction.clientName}</p>
                    <p className="text-xs text-slate-500">
                      {interaction.propertyTitle} • {dateFmt.format(new Date(interaction.updatedAt))}
                    </p>
                  </div>
                  <StatusBadge status={interaction.status} />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No recent client interactions.</p>
          )}
        </div>
      </div>
    </div>
  );
}
