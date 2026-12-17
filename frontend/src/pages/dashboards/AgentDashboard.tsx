import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Building2, CalendarCheck, Check, CheckCircle2, Copy, Download, Inbox, RefreshCw, Users, X } from 'lucide-react';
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
    clientPhone?: string;
    propertyTitle: string;
    status: string;
    message?: string;
    createdAt?: string;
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

const dateTimeFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function formatLastUpdated(value?: string): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return dateTimeFmt.format(parsed);
}

export function AgentDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<AgentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enquirySearch, setEnquirySearch] = useState('');
  const [selectedEnquiry, setSelectedEnquiry] = useState<AgentDashboardData['recentClientInteractions'][number] | null>(null);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'failed' | null>(null);

  const normalizePhoneForTel = (phone?: string): string | null => {
    if (!phone) return null;
    const cleaned = phone.trim().replace(/[^\d+]/g, '');
    const digits = cleaned.replace(/\D/g, '');
    return digits.length >= 7 ? cleaned : null;
  };

  const escapeCsvCell = (value?: string) => {
    const str = value ?? '';
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const handleExportCsv = () => {
    const headers = ['Customer Name', 'Property', 'Status', 'Message', 'Created At'];
    const rows = allEnquiries.map((enquiry) =>
      [
        escapeCsvCell(enquiry.clientName),
        escapeCsvCell(enquiry.propertyTitle),
        escapeCsvCell(enquiry.status),
        escapeCsvCell(enquiry.message),
        escapeCsvCell(enquiry.createdAt || enquiry.updatedAt),
      ].join(',')
    );
    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'agent-enquiries.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyContact = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
    setTimeout(() => setCopyStatus(null), 2000);
  };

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
  const allEnquiries = data?.recentClientInteractions ?? [];
  const enquiryStatusSummary = allEnquiries.reduce(
    (acc, item) => {
      const s = item.status.toLowerCase();
      if (s === 'submitted' || s === 'pending') acc.pending += 1;
      else if (s === 'under_review' || s === 'active') acc.active += 1;
      else if (s === 'approved' || s === 'rejected' || s === 'completed') acc.completed += 1;
      return acc;
    },
    { pending: 0, active: 0, completed: 0 }
  );
  const normalizedSearch = enquirySearch.trim().toLowerCase();
  const getTimestamp = (value?: string) => {
    if (!value) return 0;
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? 0 : ms;
  };

  const filteredEnquiries = (data?.recentClientInteractions ?? [])
    .filter((enquiry) =>
      normalizedSearch ? enquiry.clientName.toLowerCase().includes(normalizedSearch) : true
    )
    .sort(
      (a, b) =>
        getTimestamp(b.createdAt || b.updatedAt) - getTimestamp(a.createdAt || a.updatedAt)
    )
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
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Enquiries</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Pending: {enquiryStatusSummary.pending} • Active: {enquiryStatusSummary.active} • Completed:{' '}
              {enquiryStatusSummary.completed}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={allEnquiries.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={fetchDashboard}
              disabled={loading}
              aria-label="Refresh enquiries"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
            {Boolean(data?.recentClientInteractions?.length) && (
              <div className="relative w-full sm:w-64">
              <input
                type="search"
                value={enquirySearch}
                onChange={(e) => setEnquirySearch(e.target.value)}
                placeholder="Search by customer name..."
                aria-label="Search enquiries by customer name"
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-3 pr-8 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              {enquirySearch && (
                <button
                  type="button"
                  onClick={() => setEnquirySearch('')}
                  aria-label="Clear enquiry search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            )}
          </div>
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
                    {(() => {
                      const lastUpdated = formatLastUpdated(enquiry.updatedAt);
                      return lastUpdated ? ` • Last updated ${lastUpdated}` : '';
                    })()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={enquiry.status} />
                  <button
                    type="button"
                    onClick={() => setSelectedEnquiry(enquiry)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    View Details
                  </button>
                </div>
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
      {selectedEnquiry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="enquiry-details-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <h3 id="enquiry-details-title" className="text-base font-semibold text-slate-900">
                Enquiry Details
              </h3>
              <button
                type="button"
                onClick={() => setSelectedEnquiry(null)}
                aria-label="Close enquiry details"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs font-medium text-slate-500">Customer</dt>
                <dd className="flex flex-wrap items-center gap-2 text-slate-900">
                  <span>
                    {selectedEnquiry.clientName}
                    {selectedEnquiry.clientEmail ? ` (${selectedEnquiry.clientEmail})` : ''}
                  </span>
                  {selectedEnquiry.clientEmail && (
                    <button
                      type="button"
                      onClick={() => handleCopyContact(selectedEnquiry.clientEmail)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copyStatus === 'copied' ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          Copied
                        </>
                      ) : copyStatus === 'failed' ? (
                        'Copy failed'
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  )}
                </dd>
              </div>
              {selectedEnquiry.clientPhone && (
                <div>
                  <dt className="text-xs font-medium text-slate-500">Phone</dt>
                  <dd className="text-slate-900">
                    {(() => {
                      const tel = normalizePhoneForTel(selectedEnquiry.clientPhone);
                      return tel ? (
                        <a href={`tel:${tel}`} className="text-indigo-600 hover:underline">
                          {selectedEnquiry.clientPhone}
                        </a>
                      ) : (
                        selectedEnquiry.clientPhone
                      );
                    })()}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs font-medium text-slate-500">Property</dt>
                <dd className="text-slate-900">{selectedEnquiry.propertyTitle}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Status</dt>
                <dd className="mt-0.5">
                  <StatusBadge status={selectedEnquiry.status} />
                </dd>
              </div>
              {(selectedEnquiry.createdAt || selectedEnquiry.updatedAt) && (
                <div>
                  <dt className="text-xs font-medium text-slate-500">Date</dt>
                  <dd className="text-slate-900">
                    {dateFmt.format(new Date(selectedEnquiry.createdAt || selectedEnquiry.updatedAt))}
                  </dd>
                </div>
              )}
              {selectedEnquiry.message && (
                <div>
                  <dt className="text-xs font-medium text-slate-500">Message</dt>
                  <dd className="whitespace-pre-wrap text-slate-700">{selectedEnquiry.message}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
