import { useEffect, useState } from 'react';
import { Building2, ShieldCheck, Users } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { apiFetch } from '../../services/api';
import { SystemHealth } from './SystemHealth';

interface AdminOverview {
  stats: { totalUsers: number; totalProperties: number; pendingVerifications: number };
  recentActivity: { id: string; event: string; label: string; createdAt: string }[];
}

export function AdminDashboard() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<AdminOverview>('/dashboard/admin/overview', { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setOverview(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">Platform-wide governance, user management, and listing approvals.</p>
      </div>

      {error ? (
        <div role="alert" className="text-sm text-red-700">
          Unable to load the admin overview.{' '}
          <button className="font-medium underline" onClick={() => {
            setError(false);
            setAttempt(value => value + 1);
          }}>Try again</button>
        </div>
      ) : !overview ? (
        <p role="status" className="text-sm text-slate-600">Loading admin overview...</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard title="Total Users" value={overview.stats.totalUsers} icon={<Users className="h-5 w-5" />} />
            <StatCard title="Total Properties" value={overview.stats.totalProperties} icon={<Building2 className="h-5 w-5" />} />
            <StatCard title="Pending Property Verifications" value={overview.stats.pendingVerifications} icon={<ShieldCheck className="h-5 w-5" />} />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Recent Platform Activity</h2>
            <div className="mt-4 divide-y divide-slate-100 text-sm">
              {overview.recentActivity.length === 0 && (
                <p className="text-slate-500">No recent activity.</p>
              )}
              {overview.recentActivity.map(({ id, event, label, createdAt }) => (
                <div key={id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0 break-words">
                    <p className="font-medium text-slate-900">{event}</p>
                    <p className="text-xs text-slate-500">{label}</p>
                  </div>
                  <time dateTime={createdAt} className="text-right text-xs text-slate-500">
                    {new Date(createdAt).toLocaleString()}
                  </time>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
      <SystemHealth />
    </div>
  );
}
