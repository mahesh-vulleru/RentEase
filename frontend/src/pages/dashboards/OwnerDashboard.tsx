import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  DollarSign,
  Home,
  Percent,
  RefreshCw,
} from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface OwnerDashboardData {
  owner: { id: string; name: string; email: string };
  summary: {
    totalProperties: number;
    occupiedProperties: number;
    vacantProperties: number;
    occupancyPercentage: number;
    totalRentalIncome: number;
    pendingRentPayments: number;
  };
  recentProperties: Array<{
    _id: string;
    title: string;
    address: { city: string; state: string };
    price: number;
    type: string;
    status: string;
  }>;
  recentActivity: Array<{
    id: string;
    title: string;
    actor: string;
    timestamp: string;
    status: string;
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

export function OwnerDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<OwnerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [income, setIncome] = useState<{
    totalRentReceived: number;
    currentMonthIncome: number;
    pendingRentAmount: number;
    successfulPaymentsCount: number;
  } | null>(null);
  const [incomeLoading, setIncomeLoading] = useState(true);
  const [incomeError, setIncomeError] = useState<string | null>(null);
  const [incomeStart, setIncomeStart] = useState('');
  const [incomeEnd, setIncomeEnd] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<OwnerDashboardData>('/v1/owner/dashboard');
      setData(res);
    } catch (err) {
      setError((err as Error).message || 'Failed to load owner dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchIncome = useCallback(async () => {
    setIncomeLoading(true);
    setIncomeError(null);
    try {
      const params = new URLSearchParams();
      if (incomeStart) params.set('startDate', incomeStart);
      if (incomeEnd) params.set('endDate', incomeEnd);
      const qs = params.toString();
      const res = await apiFetch<{
        totalRentReceived: number;
        currentMonthIncome: number;
        pendingRentAmount: number;
        successfulPaymentsCount: number;
      }>(`/v1/owner/dashboard/income${qs ? `?${qs}` : ''}`);
      setIncome(res);
    } catch (err) {
      setIncomeError((err as Error).message || 'Failed to load rental income summary');
    } finally {
      setIncomeLoading(false);
    }
  }, [incomeStart, incomeEnd]);

  useEffect(() => {
    fetchDashboard();
    fetchIncome();
  }, [fetchDashboard, fetchIncome]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <div className="flex items-center gap-2 font-semibold">
          <AlertCircle className="h-5 w-5" />
          <span>Unable to load Owner Dashboard</span>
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
    totalProperties: 0,
    occupiedProperties: 0,
    vacantProperties: 0,
    occupancyPercentage: 0,
    totalRentalIncome: 0,
    pendingRentPayments: 0,
  };
  const ownerName = data?.owner?.name || user?.name || 'Owner';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Welcome back, {ownerName}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Monitor your property portfolio, occupancy rate, and verified rental income.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Total Properties"
          value={summary.totalProperties}
          subtitle="In your portfolio"
          icon={<Building2 className="h-5 w-5" />}
        />
        <StatCard
          title="Occupied Properties"
          value={summary.occupiedProperties}
          subtitle="Currently rented"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          title="Vacant Properties"
          value={summary.vacantProperties}
          subtitle="Available for rent"
          icon={<Home className="h-5 w-5" />}
        />
        <StatCard
          title="Occupancy Rate"
          value={`${summary.occupancyPercentage}%`}
          subtitle="Portfolio utilization"
          icon={<Percent className="h-5 w-5" />}
        />
        <StatCard
          title="Rental Income Received"
          value={currencyFmt.format(summary.totalRentalIncome)}
          subtitle="Verified paid transactions"
          icon={<DollarSign className="h-5 w-5" />}
        />
        <StatCard
          title="Pending Rent Payments"
          value={summary.pendingRentPayments}
          subtitle="Pending or overdue"
          icon={<Clock className="h-5 w-5" />}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="text-base font-semibold text-slate-900">Rental Income Summary</h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={incomeStart}
              onChange={(e) => setIncomeStart(e.target.value)}
              aria-label="Income start date"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={incomeEnd}
              onChange={(e) => setIncomeEnd(e.target.value)}
              aria-label="Income end date"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
        </div>
        {incomeLoading ? (
          <div className="mt-4 h-20 animate-pulse rounded-lg bg-slate-100" />
        ) : incomeError ? (
          <div className="mt-3 flex items-center justify-between rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
            <span>{incomeError}</span>
            <button onClick={fetchIncome} className="font-semibold underline">
              Retry
            </button>
          </div>
        ) : !income || (income.totalRentReceived === 0 && income.pendingRentAmount === 0 && income.successfulPaymentsCount === 0) ? (
          <p className="mt-3 text-sm text-slate-500">No payment transactions found for the selected period.</p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Total Rent Received</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{currencyFmt.format(income.totalRentReceived)}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Current Month Income</p>
              <p className="mt-1 text-lg font-bold text-emerald-700">{currencyFmt.format(income.currentMonthIncome)}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Pending Rent Amount</p>
              <p className="mt-1 text-lg font-bold text-amber-700">{currencyFmt.format(income.pendingRentAmount)}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Successful Payments</p>
              <p className="mt-1 text-lg font-bold text-indigo-600">{income.successfulPaymentsCount}</p>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Recent Property Listings</h2>
          {data?.recentProperties.length ? (
            <div className="mt-4 divide-y divide-slate-100 text-sm">
              {data.recentProperties.map((prop) => (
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
            <p className="mt-4 text-sm text-slate-500">No properties in your portfolio yet.</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Recent Rental Activity</h2>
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
            <p className="mt-4 text-sm text-slate-500">No recent rental activity.</p>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Property Overview</h2>
        {data?.recentProperties.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="pb-3">Property</th>
                  <th className="pb-3">Location</th>
                  <th className="pb-3">Monthly Rent</th>
                  <th className="pb-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentProperties.map((row) => (
                  <tr key={row._id}>
                    <td className="py-3 font-medium text-slate-900">{row.title}</td>
                    <td className="py-3 text-slate-600">
                      {row.address.city}, {row.address.state}
                    </td>
                    <td className="py-3 font-medium text-slate-900">{currencyFmt.format(row.price)}</td>
                    <td className="py-3">
                      <StatusBadge status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500">No properties to display.</p>
        )}
      </div>
    </div>
  );
}
