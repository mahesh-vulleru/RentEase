import { CreditCard, FileText, Home, Wrench } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';

export function TenantDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tenant Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">Manage your lease, rent payments, and maintenance requests.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Active Lease" value="1" subtitle="Skyline Loft #4B" icon={<Home className="h-5 w-5" />} />
        <StatCard title="Next Rent Due" value="$3,400" subtitle="Due 1st of next month" icon={<CreditCard className="h-5 w-5" />} />
        <StatCard title="Open Requests" value="1" subtitle="Kitchen faucet repair" icon={<Wrench className="h-5 w-5" />} />
        <StatCard title="Lease Ends" value="Nov 2026" subtitle="Auto-renewal eligible" icon={<FileText className="h-5 w-5" />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Recent Rent Payments</h2>
          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {[
              { date: 'Dec 01, 2026', amount: '$3,400', status: 'paid' },
              { date: 'Nov 01, 2026', amount: '$3,400', status: 'paid' },
            ].map((p) => (
              <div key={p.date} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium text-slate-800">{p.date}</p>
                  <p className="text-xs text-slate-500">Monthly Rent</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-slate-900">{p.amount}</span>
                  <StatusBadge status={p.status} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Maintenance Requests</h2>
          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {[
              { title: 'Kitchen faucet leak', priority: 'Medium', status: 'in_progress' },
              { title: 'HVAC filter replacement', priority: 'Low', status: 'resolved' },
            ].map((req) => (
              <div key={req.title} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium text-slate-800">{req.title}</p>
                  <p className="text-xs text-slate-500">Priority: {req.priority}</p>
                </div>
                <StatusBadge status={req.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
