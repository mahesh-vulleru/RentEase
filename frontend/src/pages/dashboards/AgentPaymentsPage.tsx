import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { apiFetch } from '../../services/api';

interface PaymentRecord {
  _id: string;
  amount: number;
  dueDate: string;
  paidDate?: string;
  status: string;
  method?: string;
  transactionRef?: string;
  tenant?: { name?: string; email?: string };
  lease?: {
    _id: string;
    monthlyRent?: number;
    property?: { title?: string; address?: { city?: string } };
  };
}

interface ReceiptData {
  receiptNumber: string;
  paymentId: string;
  transactionRef: string | null;
  amount: number;
  paidDate: string;
  method: string;
  tenant?: { name?: string; email?: string };
  lease?: { property?: { title?: string } };
}

interface PaymentsResponse {
  payments: PaymentRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

const currencyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function AgentPaymentsPage() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedPayment, setSelectedPayment] = useState<PaymentRecord | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [receiptError, setReceiptError] = useState('');

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10' });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);

      const res = await apiFetch<PaymentsResponse>(`/v1/agent/payments?${params.toString()}`);
      setPayments(res.payments);
      setTotalPages(res.pagination.totalPages);
      setTotal(res.pagination.total);
    } catch (err) {
      setError((err as Error).message || 'Failed to load payment records');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const openReceipt = async (paymentId: string) => {
    setReceiptError('');
    try {
      const res = await apiFetch<{ receipt: ReceiptData }>(`/v1/agent/payments/${paymentId}/receipt`);
      setReceipt(res.receipt);
    } catch (err) {
      setReceiptError((err as Error).message || 'Unable to load receipt');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Rent Payments &amp; Receipts</h1>
        <p className="mt-1 text-sm text-slate-600">{total} payment records for your assigned properties</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search reference or method..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="overdue">Overdue</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {receiptError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{receiptError}</div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-5 w-5" />
            <span>Unable to load payments</span>
          </div>
          <p className="mt-1 text-sm text-rose-700">{error}</p>
          <button
            onClick={fetchPayments}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      ) : payments.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <CreditCard className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">No payment records found</h2>
          <p className="mt-1 text-sm text-slate-500">Try adjusting your search or status filter.</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Due / Paid</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{p.tenant?.name || 'Tenant'}</p>
                      <p className="text-xs text-slate-500">{p.tenant?.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.lease?.property?.title || 'Assigned Property'}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{currencyFmt.format(p.amount)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>Due: {dateFmt.format(new Date(p.dueDate))}</div>
                      {p.paidDate && <div>Paid: {dateFmt.format(new Date(p.paidDate))}</div>}
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-600">{p.method?.replace(/_/g, ' ') || '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setSelectedPayment(p)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="Payment Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {p.status === 'paid' && (
                          <button
                            onClick={() => openReceipt(p._id)}
                            className="rounded p-1.5 text-indigo-600 hover:bg-indigo-50"
                            title="View Receipt"
                          >
                            <Receipt className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-slate-500">Page {page} of {totalPages}</p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-50"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      {selectedPayment && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h2 className="text-lg font-bold text-slate-900">Payment Details</h2>
              <button onClick={() => setSelectedPayment(null)} className="rounded p-1 text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 space-y-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Tenant</p>
                <p className="font-medium text-slate-900">{selectedPayment.tenant?.name || 'Tenant'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Amount</p>
                <p className="text-lg font-bold text-slate-900">{currencyFmt.format(selectedPayment.amount)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <div className="mt-1"><StatusBadge status={selectedPayment.status} /></div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Transaction Reference</p>
                <p className="font-mono text-xs text-slate-700">{selectedPayment.transactionRef || '—'}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {receipt && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">Payment Receipt</h2>
              <button onClick={() => setReceipt(null)} className="rounded p-1 text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt #</span>
                <span className="font-mono font-semibold text-slate-900">{receipt.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tenant</span>
                <span className="font-medium text-slate-900">{receipt.tenant?.name || 'Tenant'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Property</span>
                <span className="text-slate-800">{receipt.lease?.property?.title || 'Assigned Property'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid</span>
                <span className="font-bold text-emerald-700">{currencyFmt.format(receipt.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Paid Date</span>
                <span className="text-slate-800">{dateFmt.format(new Date(receipt.paidDate))}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Method</span>
                <span className="capitalize text-slate-800">{receipt.method.replace(/_/g, ' ')}</span>
              </div>
              {receipt.transactionRef && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Transaction Ref</span>
                  <span className="font-mono text-xs text-slate-700">{receipt.transactionRef}</span>
                </div>
              )}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Printer className="h-3.5 w-3.5" /> Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
