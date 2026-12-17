import { useEffect, useRef, useState } from 'react';
import { CalendarCheck, CalendarClock, CalendarX, CheckCircle } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { apiFetch } from '../../services/api';

const icons = { Pending: CalendarClock, Confirmed: CalendarCheck, Completed: CheckCircle, Cancelled: CalendarX };
type Status = keyof typeof icons;
const statuses = Object.keys(icons) as Status[];
type Booking = {
  _id: string;
  tenantName: string;
  property: { title: string; owner: { name: string } | null } | null;
  createdAt: string;
  visitDate: string;
  timeSlot: string;
  status: Status;
};
type Details = Booking & {
  tenantEmail: string;
  tenantPhone?: string;
  notes?: string;
  history: { previousStatus?: Status; status: Status; changedAt: string; changedBy: { name: string } | null; note?: string }[];
};
type Results = { bookings: Booking[]; counts: Record<Status, number>; total: number; totalPages: number };
const control = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50';
const date = (value: string) => new Date(value).toLocaleDateString(undefined, { timeZone: 'UTC' });

function useBookings<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError('');
    apiFetch<T>('/admin/bookings' + path, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message || 'Unable to load bookings.'); });
    return () => controller.abort();
  }, [path, attempt]);
  const feedback = error ? (
    <p role="alert" className="py-4 text-red-700">{error}{' '}
      <button className="underline" onClick={() => setAttempt(n => n + 1)}>Retry</button>
    </p>
  ) : <p role="status" className="py-4 text-slate-500">Loading visit bookings...</p>;
  return { data, feedback, refresh: () => setAttempt(n => n + 1) };
}

function BookingDetails({ id, close, refreshList }: { id: string; close: () => void; refreshList: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { data, feedback, refresh } = useBookings<{ booking: Details }>('/' + id);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const booking = data?.booking;
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function update(status: Exclude<Status, 'Pending'>) {
    if (!booking || saving) return;
    const cancel = status === 'Cancelled';
    if (cancel && !reason.trim()) return;
    setSaving(true);
    setNotice('');
    setFailure('');
    try {
      await apiFetch('/admin/bookings/' + id + (cancel ? '/cancel' : '/status'), {
        method: 'PATCH',
        body: JSON.stringify({ previousStatus: booking.status, status, reason: cancel ? reason.trim() : undefined }),
      });
      setNotice('Visit booking ' + status.toLowerCase() + '.');
      setReason('');
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'Unable to update visit.');
    } finally {
      setSaving(false);
      setCancelling(false);
      refresh();
      refreshList();
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="booking-title" onClose={close} onCancel={event => { if (saving) event.preventDefault(); }}
      className="m-auto w-full max-w-lg rounded-xl p-6 text-sm shadow-lg backdrop:bg-slate-900/40">
      <div className="flex items-center justify-between">
        <h2 id="booking-title" className="text-lg font-semibold">Property visit booking</h2>
        <button disabled={saving} className={control} onClick={() => dialog.current?.close()}>Close</button>
      </div>
      {notice && <p role="status" className="mt-3 text-emerald-700">{notice}</p>}
      {failure && <p role="alert" className="mt-3 text-red-700">{failure}</p>}
      {!booking ? feedback : (
        <div className="mt-4 space-y-4 break-words text-slate-700">
          <p className="font-mono">{booking._id}</p>
          <StatusBadge status={booking.status.toLowerCase()} />
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
            <dt>Tenant</dt><dd>{[booking.tenantName, booking.tenantEmail, booking.tenantPhone].filter(Boolean).join(' · ')}</dd>
            <dt>Property</dt><dd>{booking.property?.title || 'Unavailable'}</dd>
            <dt>Owner</dt><dd>{booking.property?.owner?.name || 'Unavailable'}</dd>
            <dt>Booked</dt><dd>{new Date(booking.createdAt).toUTCString()}</dd>
            <dt>Visit</dt><dd>{date(booking.visitDate)} · {booking.timeSlot}</dd>
            {booking.notes && <><dt>Notes</dt><dd>{booking.notes}</dd></>}
          </dl>
          {(booking.status === 'Pending' || booking.status === 'Confirmed') && (
            cancelling ? (
              <div className="space-y-3 rounded-lg border border-red-200 p-4">
                <h3 className="font-semibold">Cancel this visit? This cannot be undone.</h3>
                <label className="block">Cancellation reason (required)
                  <textarea autoFocus required maxLength={1000} disabled={saving} value={reason}
                    onChange={e => setReason(e.target.value)} className={control + ' mt-1 w-full'} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button className={control} disabled={saving} onClick={() => { setCancelling(false); setReason(''); }}>Keep booking</button>
                  <button className="rounded-lg bg-red-700 px-3 py-2 text-white disabled:opacity-50"
                    disabled={saving || !reason.trim()} onClick={() => update('Cancelled')}>
                    {saving ? 'Cancelling...' : 'Confirm cancellation'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button className="rounded-lg bg-indigo-600 px-3 py-2 text-white disabled:opacity-50" disabled={saving}
                  onClick={() => update(booking.status === 'Pending' ? 'Confirmed' : 'Completed')}>
                  {saving ? 'Saving...' : booking.status === 'Pending' ? 'Confirm visit' : 'Mark completed'}
                </button>
                <button className={control + ' text-red-700'} disabled={saving}
                  onClick={() => { setCancelling(true); setFailure(''); setNotice(''); }}>Cancel booking</button>
              </div>
            )
          )}
          <h3 className="font-semibold">Booking history</h3>
          {!booking.history?.length ? <p>No history recorded.</p> : (
            <ol className="ml-2 border-l border-indigo-200">
              {booking.history.map((entry, index) => (
                <li key={index} className="relative space-y-1 pb-4 pl-5">
                  <span aria-hidden className="absolute -left-1.5 top-1 h-3 w-3 rounded-full bg-indigo-500" />
                  <strong>{entry.previousStatus && entry.previousStatus + ' → '}{entry.status}</strong> · {entry.changedBy?.name || 'User unavailable'}
                  <p className="text-xs text-slate-500">{new Date(entry.changedAt).toUTCString()}</p>
                  {entry.note && <p>{entry.note}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </dialog>
  );
}

export function AdminBookings() {
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState('');
  const [invalid, setInvalid] = useState(false);
  const { data, feedback, refresh } = useBookings<Results>('?page=' + page + '&' + filters);
  useEffect(() => {
    if (data && page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages));
  }, [data, page]);

  return (
    <div className="space-y-6 text-sm text-slate-900">
      <div>
        <h1 className="text-2xl font-bold">Property Visit Bookings</h1>
        <p className="mt-1 text-slate-600">Counts reflect the search and booking dates across all statuses.</p>
      </div>
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statuses.map(status => {
            const Icon = icons[status];
            return <StatCard key={status} title={status} value={data.counts[status]} icon={<Icon className="h-5 w-5" />} />;
          })}
        </div>
      )}
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        const params = new URLSearchParams();
        new FormData(event.currentTarget).forEach((value, key) => {
          if (String(value).trim()) params.set(key, String(value).trim());
        });
        const from = params.get('from');
        const to = params.get('to');
        if (from && to && from > to) { setInvalid(true); return; }
        setInvalid(false);
        setPage(1);
        setFilters(params.toString());
      }} onReset={() => { setPage(1); setFilters(''); setInvalid(false); }}>
        <input type="search" name="search" aria-label="Search bookings" placeholder="Booking ID, tenant or property"
          maxLength={100} className={control + ' min-w-56 flex-1'} />
        <select name="status" aria-label="Booking status" className={control}>
          <option value="">All statuses</option>
          {statuses.map(status => <option key={status}>{status}</option>)}
        </select>
        <label className="grid gap-1">Booked from (UTC)<input className={control} type="date" name="from" /></label>
        <label className="grid gap-1">Through (UTC)<input className={control} type="date" name="to" /></label>
        <button className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white">Search</button>
        <button type="reset" className={control}>Reset</button>
      </form>
      {invalid && <p role="alert" className="text-red-700">End date must be on or after the start date.</p>}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        {!data ? feedback : (
          <>
            {!data.bookings.length ? <p role="status">No visit bookings found.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-left">
                  <thead className="text-slate-500"><tr>
                    {['Booking ID', 'Tenant', 'Property', 'Owner', 'Booking date (UTC)', 'Status'].map(label =>
                      <th key={label} className="px-3 py-2 font-medium">{label}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.bookings.map(item => (
                      <tr key={item._id}>
                        <td className="px-3 py-4">
                          <button className="font-mono text-xs text-indigo-700 underline" aria-label={'View booking ' + item._id}
                            onClick={() => setSelected(item._id)}>{item._id}</button>
                        </td>
                        <td className="px-3">{item.tenantName}</td>
                        <td className="px-3">{item.property?.title || 'Unavailable'}</td>
                        <td className="px-3">{item.property?.owner?.name || 'Unavailable'}</td>
                        <td className="px-3">{date(item.createdAt)}</td>
                        <td className="px-3"><StatusBadge status={item.status.toLowerCase()} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {(data.totalPages > 1 || page > 1) && (
              <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
                {data.total} bookings · Page {page} of {data.totalPages}
                <button className={control} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                <button className={control} disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
              </div>
            )}
          </>
        )}
      </section>
      {selected && <BookingDetails id={selected} close={() => setSelected('')} refreshList={refresh} />}
    </div>
  );
}
