import { useState } from 'react';
import { Building2, DollarSign, FileCheck, Plus, Wrench } from 'lucide-react';
import { OwnerPropertyForm } from '../../components/owner/OwnerPropertyForm';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';

export function OwnerDashboard() {
  const [showForm, setShowForm] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Owner Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">Monitor portfolio occupancy, rental revenue, and property health.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Close Form' : 'Add Property'}
        </button>
      </div>

      {showForm && <OwnerPropertyForm />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Properties" value="6" subtitle="5 occupied, 1 available" icon={<Building2 className="h-5 w-5" />} />
        <StatCard title="Monthly Revenue" value="$16,800" subtitle="+4.2% vs last month" icon={<DollarSign className="h-5 w-5" />} />
        <StatCard title="Active Leases" value="5" subtitle="100% on-time payments" icon={<FileCheck className="h-5 w-5" />} />
        <StatCard title="Open Maintenance" value="2" subtitle="Assigned to agents" icon={<Wrench className="h-5 w-5" />} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Portfolio Overview</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="pb-3">Property</th>
                <th className="pb-3">City</th>
                <th className="pb-3">Monthly Rent</th>
                <th className="pb-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                { name: 'Skyline Loft #4B', city: 'San Francisco, CA', rent: '$3,400', status: 'rented' },
                { name: 'Maple Grove Townhouse', city: 'Austin, TX', rent: '$2,750', status: 'available' },
                { name: 'Harborview Studio', city: 'Seattle, WA', rent: '$2,100', status: 'rented' },
              ].map((row) => (
                <tr key={row.name}>
                  <td className="py-3 font-medium text-slate-900">{row.name}</td>
                  <td className="py-3 text-slate-600">{row.city}</td>
                  <td className="py-3 font-medium text-slate-900">{row.rent}</td>
                  <td className="py-3"><StatusBadge status={row.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
