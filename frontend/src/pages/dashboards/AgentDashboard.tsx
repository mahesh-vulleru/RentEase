import { Building2, CalendarCheck, DollarSign, Users } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';

export function AgentDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Agent Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">Track assigned listings, client viewings, and leasing pipeline.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Assigned Listings" value="9" subtitle="3 featured" icon={<Building2 className="h-5 w-5" />} />
        <StatCard title="Active Inquiries" value="14" subtitle="4 new today" icon={<Users className="h-5 w-5" />} />
        <StatCard title="Scheduled Viewings" value="5" subtitle="Next at 2:00 PM" icon={<CalendarCheck className="h-5 w-5" />} />
        <StatCard title="Est. Commissions" value="$4,250" subtitle="This month" icon={<DollarSign className="h-5 w-5" />} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Upcoming Viewings &amp; Applications</h2>
        <div className="mt-4 divide-y divide-slate-100 text-sm">
          {[
            { client: 'Jordan Lee', property: 'Skyline Loft #4B', time: 'Today, 2:00 PM', status: 'active' },
            { client: 'Taylor Brooks', property: 'Maple Grove Townhouse', time: 'Tomorrow, 11:00 AM', status: 'pending' },
          ].map((item) => (
            <div key={item.client} className="flex items-center justify-between py-3">
              <div>
                <p className="font-medium text-slate-900">{item.client}</p>
                <p className="text-xs text-slate-500">{item.property} • {item.time}</p>
              </div>
              <StatusBadge status={item.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
