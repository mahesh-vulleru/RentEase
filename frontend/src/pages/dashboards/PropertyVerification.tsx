import { useEffect, useRef, useState } from 'react';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { apiFetch } from '../../services/api';
import type { Property, User } from '../../types';

type Decision = 'approved' | 'rejected';
export type Listing = Omit<Property, 'status' | 'price'> & {
  price?: number;
  status: Property['status'] | 'rejected';
  createdAt?: string;
  verification?: string;
  availabilityLabel?: string;
  owner: Pick<User, 'name' | 'email' | 'phone'> | null;
  updatedAt?: string;
  decision?: Decision;
  reviewedBy?: { name: string };
  reviewedAt?: string;
  rejectionReason?: string;
};
type Queue = { properties: Listing[]; total: number; totalPages: number };
const endpoint = '/admin/properties';
const apiOrigin = new URL(import.meta.env.VITE_API_URL || 'http://localhost:5000/api', window.location.origin).origin;
const button = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50';
const primary = 'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50';

export function propertyImage(url: string) {
  return url.startsWith('/uploads/') ? apiOrigin + url : url;
}

export function propertyRent(item: Listing) {
  return (item.monthlyRent ?? item.price)?.toLocaleString() ?? 'Unavailable';
}

export function PropertyPreview({ item, close, saved }: {
  item: Listing; close: () => void; saved?: (decision: Decision) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [decision, setDecision] = useState<Decision>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  const { street, city, state, zipCode, country } = item.address;

  async function confirm() {
    if (!saved || !decision || busy) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch(endpoint + '/' + item._id + '/verification', {
        method: 'PATCH',
        body: JSON.stringify({ decision, updatedAt: item.updatedAt,
          reason: decision === 'rejected' ? reason.trim() : undefined }),
      });
      saved(decision);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save decision.');
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} onClose={close} onCancel={event => { if (busy) event.preventDefault(); }}
      aria-labelledby="review-title" className="m-auto w-full max-w-xl rounded-xl p-6 shadow-lg backdrop:bg-slate-900/40">
      <div className="space-y-4 break-words text-sm text-slate-700">
        <div className="flex items-start justify-between gap-4">
          <h2 id="review-title" className="min-w-0 text-lg font-semibold text-slate-900">{item.title}</h2>
          <button className={button} disabled={busy} onClick={() => dialog.current?.close()}>Close</button>
        </div>
        {decision ? (
          <>
            <p className="font-medium">{decision === 'approved' ? 'Approve and publish this property?' : 'Reject this property?'}</p>
            {decision === 'rejected' && (
              <label className="block">Rejection reason (required)
                <textarea required maxLength={1000} disabled={busy} value={reason} rows={4}
                  onChange={e => setReason(e.target.value)} className={button + ' mt-2 w-full'} />
              </label>
            )}
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <div className="flex justify-end gap-3">
              <button className={button} disabled={busy} onClick={() => { setDecision(undefined); setError(''); }}>Cancel</button>
              <button className={primary} disabled={busy || (decision === 'rejected' && !reason.trim())} onClick={confirm}>
                {busy ? 'Saving...' : decision === 'approved' ? 'Confirm approval' : 'Confirm rejection'}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>{[street, city, state, zipCode, country].filter(Boolean).join(', ')}</p>
            <p className="capitalize">{item.type} · Monthly rent {propertyRent(item)} · {item.bedrooms} bedrooms · {item.bathrooms} bathrooms
              {item.areaSqFt != null && ' · ' + item.areaSqFt + ' sq ft'}</p>
            {!saved && (
              <div className="space-y-2">
                <p>Listing <StatusBadge status={item.status} /> · Availability <StatusBadge status={item.availabilityLabel ?? 'unknown'} /></p>
                <p>Verification <StatusBadge status={item.verification ?? 'not_recorded'} /></p>
                {item.createdAt && <p>Listed {new Date(item.createdAt).toLocaleDateString()}</p>}
                {item.securityDeposit != null && <p>Security deposit {item.securityDeposit.toLocaleString()}</p>}
              </div>
            )}
            <p>{item.description}</p>
            {!!item.amenities?.length && <p>{item.amenities.join(', ')}</p>}
            <div className="flex gap-2 overflow-x-auto">
              {item.images?.map((url, index) => (
                <img key={index} src={propertyImage(url)}
                  alt={'Property photo ' + (index + 1)} className="h-44 rounded-lg" />
              ))}
            </div>
            <div className="rounded-lg bg-slate-50 p-4">
              <h3 className="font-semibold">Owner</h3>
              {item.owner ? <p>{[item.owner.name, item.owner.email, item.owner.phone].filter(Boolean).join(' · ')}</p> : 'Owner unavailable'}
            </div>
            {item.decision ? (
              <div className="space-y-2">
                <StatusBadge status={item.decision} />
                <p>{item.reviewedBy?.name || 'Reviewer unavailable'} · {item.reviewedAt && new Date(item.reviewedAt).toLocaleString()}</p>
                {item.rejectionReason && <p>Reason: {item.rejectionReason}</p>}
              </div>
            ) : saved && (
              <div className="flex justify-end gap-3">
                <button className={button + ' text-red-700'} onClick={() => setDecision('rejected')}>Reject</button>
                <button className={primary} onClick={() => setDecision('approved')}>Approve</button>
              </div>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}

export function PropertyVerification() {
  const [status, setStatus] = useState<'pending' | Decision>('pending');
  const [filters, setFilters] = useState('');
  const [page, setPage] = useState(1);
  const [queue, setQueue] = useState<Queue>();
  const [selected, setSelected] = useState<Listing>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const refresh = () => setRevision(n => n + 1);

  useEffect(() => {
    const controller = new AbortController();
    setQueue(undefined);
    setError(false);
    apiFetch<Queue>(endpoint + '?status=' + status + '&page=' + page + '&' + filters, { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return;
        if (page > 1 && page > data.totalPages) setPage(Math.max(1, data.totalPages));
        else setQueue(data);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [status, filters, page, revision]);

  return (
    <div className="space-y-6 text-sm text-slate-900">
      <h1 className="text-2xl font-bold">Property Verification</h1>
      <div className="flex gap-2 border-b border-slate-200">
        {(['pending', 'approved', 'rejected'] as const).map(tab => (
          <button key={tab} aria-pressed={status === tab} onClick={() => { setStatus(tab); setPage(1); setNotice(''); }}
            className={'border-b-2 px-3 py-2 font-medium capitalize ' + (status === tab ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500')}>
            {tab}
          </button>
        ))}
      </div>
      <form className="flex flex-wrap gap-3" onSubmit={event => {
        event.preventDefault();
        const params = new URLSearchParams();
        new FormData(event.currentTarget).forEach((value, key) => {
          if (String(value).trim()) params.set(key, String(value).trim());
        });
        setFilters(params.toString());
        setPage(1);
        setNotice('');
      }} onReset={() => { setFilters(''); setPage(1); setNotice(''); }}>
        <input type="search" name="search" maxLength={100} className={button + ' flex-1'}
          aria-label="Search properties" placeholder="Title, street or city" />
        <select name="type" aria-label="Property type" className={button}>
          <option value="">All types</option>
          {['Apartment', 'House', 'Villa', 'Studio', 'Commercial'].map(type =>
            <option key={type} value={type.toLowerCase()}>{type}</option>)}
        </select>
        <button className={primary}>Search</button>
        <button type="reset" className={button}>Reset</button>
        <button type="button" className={button} onClick={refresh}>Refresh</button>
      </form>
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      <section className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-5 shadow-sm">
        {error ? <p role="alert" className="py-5 text-red-700">Unable to load properties. <button className="underline" onClick={refresh}>Retry</button></p>
          : !queue ? <p role="status" className="py-5">Loading properties...</p>
          : !queue.properties.length ? <p role="status" className="py-5">No {status} properties found.</p>
          : queue.properties.map(item => (
            <div key={item._id} className="flex flex-wrap items-center gap-4 py-4">
              <div className="min-w-0 flex-1 break-words">
                <h2 className="font-semibold">{item.title}</h2>
                <p className="text-slate-500">{item.address.city} · {item.type} · {item.owner?.name || 'Owner unavailable'}</p>
              </div>
              <StatusBadge status={status} />
              <button className={button} onClick={() => setSelected(item)}>{status === 'pending' ? 'Review' : 'Details'}</button>
            </div>
          ))}
        {queue && queue.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-end gap-3 py-4">
            {queue.total} properties · Page {page} of {queue.totalPages}
            <button className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button className={button} disabled={page >= queue.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </section>
      {selected && <PropertyPreview item={selected} close={() => setSelected(undefined)} saved={decision => {
        setNotice(selected.title + ' was ' + decision + '.');
        setSelected(undefined);
        refresh();
      }} />}
    </div>
  );
}
