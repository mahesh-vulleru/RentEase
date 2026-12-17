import { useCallback, useEffect, useState } from 'react';
import { CreditCard, FileText, RefreshCw } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface LeaseRecord {
  _id: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  securityDeposit: number;
  status: string;
  property?: { title?: string; address?: { city?: string; state?: string } };
  owner?: { name?: string; email?: string };
}

interface PaymentRecord {
  _id: string;
  amount: number;
  dueDate: string;
  paidDate?: string;
  status: string;
  method?: string;
  transactionRef?: string;
}

interface PaymentsResponse {
  leases: LeaseRecord[];
  payments: PaymentRecord[];
  summary: {
    totalPaid: number;
    totalPending: number;
    totalOverdue: number;
  };
}

export function TenantPaymentsPage() {
  const { token } = useAuth();
  const [data, setData] = useState<PaymentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [method, setMethod] = useState<'card' | 'bank_transfer' | 'ach' | 'cash'>('card');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = useCallback(async () => {
    if (!token) {
      setData({ leases: [], payments: [], summary: { totalPaid: 0, totalPending: 0, totalOverdue: 0 } });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<PaymentsResponse>('/tenant/payments');
      setData(res);
    } catch (err) {
      setError((err as Error).message || 'Unable to load leases and payments.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePay = async (paymentId: string) => {
    setPayingId(paymentId);
    setError('');
    setSuccess('');
    try {
      const res = await apiFetch<{ message: string }>(`/tenant/payments/${paymentId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ method }),
      });
      setSuccess(res.message || 'Rent payment recorded.');
      await loadData();
    } catch (err) {
      setError((err as Error).message || 'Unable to record rent payment.');
    } finally {
      setPayingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Leases & Rent Payments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review your lease terms, upcoming rent invoices, and payment history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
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

      {success && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Paid"
          value={`$${(data?.summary.totalPaid ?? 0).toLocaleString()}`}
          subtitle="Completed payments"
          icon={<CreditCard className="h-5 w-5" />}
        />
        <StatCard
          title="Pending Due"
          value={`$${(data?.summary.totalPending ?? 0).toLocaleString()}`}
          subtitle="Upcoming rent invoices"
          icon={<FileText className="h-5 w-5" />}
        />
        <StatCard
          title="Overdue"
          value={`$${(data?.summary.totalOverdue ?? 0).toLocaleString()}`}
          subtitle="Requires prompt payment"
          icon={<CreditCard className="h-5 w-5" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Your Leases</h2>
          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading leases...</p>
          ) : data && data.leases.length > 0 ? (
            <div className="mt-4 space-y-3">
              {data.leases.map((lease) => (
                <div key={lease._id} className="rounded-lg border border-slate-100 p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">{lease.property?.title ?? 'Lease'}</p>
                    <StatusBadge status={lease.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(lease.startDate).toLocaleDateString()} –{' '}
                    {new Date(lease.endDate).toLocaleDateString()}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                    <span>Rent: ${lease.monthlyRent.toLocaleString()}/mo</span>
                    <span>Deposit: ${lease.securityDeposit.toLocaleString()}</span>
                  </div>
                  {lease.owner?.name && (
                    <p className="mt-1 text-xs text-slate-400">Owner: {lease.owner.name}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No active or past leases found.</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">Payment Ledger</h2>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span>Pay via:</span>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as 'card' | 'bank_transfer' | 'ach' | 'cash')}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-none"
              >
                <option value="card">Card</option>
                <option value="ach">ACH</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
              </select>
            </label>
          </div>

          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading payment ledger...</p>
          ) : data && data.payments.length > 0 ? (
            <div className="mt-4 divide-y divide-slate-100 text-sm">
              {data.payments.map((payment) => (
                <div key={payment._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-slate-800">
                      Due {new Date(payment.dueDate).toLocaleDateString()}
                    </p>
                    <p className="text-xs text-slate-500">
                      {payment.transactionRef
                        ? `Ref: ${payment.transactionRef}`
                        : payment.method
                        ? `Method: ${payment.method.replace('_', ' ')}`
                        : 'Monthly rent invoice'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-slate-900">${payment.amount.toLocaleString()}</span>
                    <StatusBadge status={payment.status} />
                    {(payment.status === 'pending' || payment.status === 'overdue') && (
                      <button
                        type="button"
                        disabled={payingId === payment._id}
                        onClick={() => void handlePay(payment._id)}
                        className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {payingId === payment._id ? 'Paying...' : 'Pay Now'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No rent invoices recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
