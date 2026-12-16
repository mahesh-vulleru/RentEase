import { Building2, FileText, ShieldCheck, Users } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';

export function AdminDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">Platform-wide governance, user management, and listing approvals.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Users" value="1,248" subtitle="Tenants, owners & agents" icon={<Users className="h-5 w-5" />} />
        <StatCard title="Listed Properties" value="342" subtitle="12 pending approval" icon={<Building2 className="h-5 w-5" />} />
        <StatCard title="Active Leases" value="289" subtitle="84.5% occupancy" icon={<FileText className="h-5 w-5" />} />
        <StatCard title="System Health" value="99.9%" subtitle="All services operational" icon={<ShieldCheck className="h-5 w-5" />} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Recent Platform Activity</h2>
        <div className="mt-4 divide-y divide-slate-100 text-sm">
          {[
            { event: 'New property submitted for approval', actor: 'Owner: Morgan Chen', status: 'pending' },
            { event: 'Lease #LE-2041 executed', actor: 'Agent: Samira Patel', status: 'active' },
            { event: 'Monthly rent batch settled', actor: 'System Billing', status: 'paid' },
          ].map((log) => (
            <div key={log.event} className="flex items-center justify-between py-3">
              <div>
                <p className="font-medium text-slate-900">{log.event}</p>
                <p className="text-xs text-slate-500">{log.actor}</p>
              </div>
              <StatusBadge status={log.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
