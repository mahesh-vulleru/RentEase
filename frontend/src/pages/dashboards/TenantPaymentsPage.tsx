import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Download, FileText, Printer, RefreshCw, Receipt, ShieldCheck, X } from 'lucide-react';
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
  depositStatus?: 'held' | 'partial_refund' | 'refunded';
  depositPaidDate?: string;
  depositNotes?: string;
  status: string;
  renewalStatus?: string;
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

interface ReceiptData {
  receiptNumber: string;
  paymentId: string;
  amount: number;
  dueDate: string;
  paidDate: string;
  method: string;
  transactionRef: string;
  propertyTitle: string;
  propertyAddress: string;
  tenantName: string;
  tenantEmail: string;
  ownerName: string;
}

interface PaymentsResponse {
  leases: LeaseRecord[];
  payments: PaymentRecord[];
  summary: {
    totalPaid: number;
    totalPending: number;
    totalOverdue: number;
    totalDepositHeld?: number;
    totalDepositRefunded?: number;
  };
}

export function TenantPaymentsPage() {
  const { token } = useAuth();
  const [data, setData] = useState<PaymentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [method, setMethod] = useState<'card' | 'bank_transfer' | 'ach' | 'cash'>('card');
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);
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

  const handleOpenReceipt = async (paymentId: string) => {
    setLoadingReceiptId(paymentId);
    setError('');
    try {
      const res = await apiFetch<{ receipt: ReceiptData }>(`/tenant/payments/${paymentId}/receipt`);
      setReceipt(res.receipt);
    } catch (err) {
      setError((err as Error).message || 'Unable to load receipt.');
    } finally {
      setLoadingReceiptId(null);
    }
  };

  const handleExportCsv = () => {
    if (!data?.payments.length) return;
    const rows = [
      ['Due Date', 'Paid Date', 'Amount', 'Status', 'Method', 'Transaction Ref'].join(','),
      ...data.payments.map((p) =>
        [
          new Date(p.dueDate).toISOString().slice(0, 10),
          p.paidDate ? new Date(p.paidDate).toISOString().slice(0, 10) : '',
          p.amount,
          p.status,
          p.method ?? '',
          p.transactionRef ?? '',
        ].join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'rentease-payments.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadReceiptTxt = () => {
    if (!receipt) return;
    const text = [
      `RENTEASE PAYMENT RECEIPT (${receipt.receiptNumber})`,
      `==========================================`,
      `Property: ${receipt.propertyTitle}`,
      `Address: ${receipt.propertyAddress}`,
      `Tenant: ${receipt.tenantName} (${receipt.tenantEmail})`,
      `Owner: ${receipt.ownerName}`,
      `Amount Paid: $${receipt.amount.toLocaleString()}`,
      `Paid Date: ${new Date(receipt.paidDate).toLocaleDateString()}`,
      `Method: ${receipt.method.replace('_', ' ').toUpperCase()}`,
      `Transaction Ref: ${receipt.transactionRef}`,
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${receipt.receiptNumber}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Leases & Rent Payments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review your lease terms, upcoming rent invoices, and downloadable receipts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data && data.payments.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
        <StatCard
          title="Deposits Held"
          value={`$${(data?.summary.totalDepositHeld ?? 0).toLocaleString()}`}
          subtitle={`Refunded: $${(data?.summary.totalDepositRefunded ?? 0).toLocaleString()}`}
          icon={<ShieldCheck className="h-5 w-5" />}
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
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={lease.status} />
                      {lease.renewalStatus && lease.renewalStatus !== 'none' && (
                        <StatusBadge status={lease.renewalStatus} />
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(lease.startDate).toLocaleDateString()} –{' '}
                    {new Date(lease.endDate).toLocaleDateString()}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                    <span>Rent: ${lease.monthlyRent.toLocaleString()}/mo</span>
                    <span className="inline-flex items-center gap-1.5">
                      Deposit: ${lease.securityDeposit.toLocaleString()}
                      <StatusBadge status={lease.depositStatus ?? 'held'} />
                    </span>
                  </div>
                  {lease.depositNotes && (
                    <p className="mt-1 text-xs text-slate-500">Deposit note: {lease.depositNotes}</p>
                  )}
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
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">${payment.amount.toLocaleString()}</span>
                    <StatusBadge status={payment.status} />
                    {payment.status === 'paid' && (
                      <button
                        type="button"
                        disabled={loadingReceiptId === payment._id}
                        onClick={() => void handleOpenReceipt(payment._id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        {loadingReceiptId === payment._id ? 'Loading...' : 'Receipt'}
                      </button>
                    )}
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

      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  RentEase Receipt
                </p>
                <h3 className="text-lg font-bold text-slate-900">{receipt.receiptNumber}</h3>
              </div>
              <button
                type="button"
                aria-label="Close receipt"
                onClick={() => setReceipt(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Property</dt>
                <dd className="font-medium text-slate-900">{receipt.propertyTitle}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Tenant</dt>
                <dd className="text-slate-800">{receipt.tenantName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Owner</dt>
                <dd className="text-slate-800">{receipt.ownerName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Paid Date</dt>
                <dd className="text-slate-800">{new Date(receipt.paidDate).toLocaleDateString()}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Method</dt>
                <dd className="uppercase text-slate-800">{receipt.method.replace('_', ' ')}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Transaction Ref</dt>
                <dd className="font-mono text-xs text-slate-700">{receipt.transactionRef}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold">
                <dt className="text-slate-900">Amount Paid</dt>
                <dd className="text-emerald-700">${receipt.amount.toLocaleString()}</dd>
              </div>
            </dl>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleDownloadReceiptTxt}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download .txt
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
