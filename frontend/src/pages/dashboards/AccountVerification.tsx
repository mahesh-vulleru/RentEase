import { useEffect, useRef, useState } from 'react';
import { Clock, ShieldCheck, Users, XCircle } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { apiFetch } from '../../services/api';

type Role = 'owner' | 'agent';
const endpoint = (role: Role) => '/admin/' + role + '-verifications';
const button = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50';
const primary = 'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50';
type Decision = 'verified' | 'rejected';
type Account = {
  id: string; name: string; email: string; submittedAt?: string;
  status: Decision | 'pending' | 'not_submitted';
};
type Profile = Account & {
  address?: string; phone?: string; createdAt?: string;
  documents: { contentType: string; data: string }[];
  reviews: { reviewer: string; decision: Decision; reviewedAt: string; reason?: string }[];
};
type Queue = {
  owners?: Account[]; agents?: Account[]; total: number; totalPages: number;
  counts: Record<'total' | 'pending' | Decision, number>;
};

function useVerification<T>(role: Role, path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const refresh = () => setAttempt(n => n + 1);
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError('');
    apiFetch<T>(endpoint(role) + path, { signal: controller.signal, cache: 'no-store' })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message || 'Unable to load verification.'); });
    return () => controller.abort();
  }, [role, path, attempt]);
  const feedback = error ? (
    <p role="alert" className="py-4 text-red-700">{error} <button onClick={refresh} className="underline">Retry</button></p>
  ) : <p role="status" className="py-4 text-slate-500">Loading verification...</p>;
  return { data, feedback, refresh };
}

function Review({ role, id, close, saved }: { role: Role; id: string; close: () => void; saved: (status: Decision) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { data: account, feedback } = useVerification<Profile>(role, '/' + id);
  const [decision, setDecision] = useState<Decision>();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function confirm() {
    if (!account || !decision || saving || (decision === 'rejected' && !reason.trim())) return;
    setSaving(true);
    setError('');
    try {
      await apiFetch(endpoint(role) + '/' + id, {
        method: 'PATCH',
        body: JSON.stringify({ decision, submittedAt: account.submittedAt, reason: reason.trim() || undefined }),
      });
      saved(decision);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save decision.');
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} onClose={close} onCancel={e => { if (saving) e.preventDefault(); }}
      aria-labelledby="account-title" className="m-auto w-full max-w-2xl rounded-xl p-6 text-sm shadow-lg backdrop:bg-slate-900/40">
      <div className="flex items-center justify-between">
        <h2 id="account-title" className="text-lg font-semibold">{role === 'agent' ? 'Agent' : 'Owner'} verification</h2>
        <button className={button} disabled={saving} onClick={() => dialog.current?.close()}>Close</button>
      </div>
      {!account ? feedback : (
        <div className="mt-4 space-y-4 break-words text-slate-700">
          <div className="space-y-1 rounded-lg bg-slate-50 p-4">
            <h3 className="font-semibold">{account.name}</h3>
            <p>{[account.email, account.phone].filter(Boolean).join(' · ')}</p>
            {account.address && <p>{account.address}</p>}
            {account.createdAt && <p>Registered {new Date(account.createdAt).toLocaleDateString()}</p>}
            {account.submittedAt && <p>Submitted {new Date(account.submittedAt).toLocaleString()}</p>}
            <StatusBadge status={account.status} />
          </div>
          {decision ? (
            <div className="space-y-3">
              <h3 className="font-semibold">{decision === 'verified' ? 'Approve' : 'Reject'} verification for {account.name}?</h3>
              <label className="grid gap-1">{decision === 'verified' ? 'Review note (optional)' : 'Rejection reason (required)'}
                <textarea className={button} rows={3} disabled={saving} required={decision === 'rejected'}
                  value={reason} maxLength={1000} onChange={e => setReason(e.target.value)} />
              </label>
              {error && <p role="alert" className="text-red-700">{error}</p>}
              <div className="flex justify-end gap-3">
                <button disabled={saving} className={button} onClick={() => { setDecision(undefined); setReason(''); setError(''); }}>Cancel</button>
                <button className={primary} disabled={saving || (decision === 'rejected' && !reason.trim())} onClick={confirm}>
                  {saving ? 'Saving...' : decision === 'verified' ? 'Confirm approval' : 'Confirm rejection'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <h3 className="font-semibold">Submitted documents</h3>
              {!account.documents.length && <p>No documents submitted.</p>}
              {account.documents.map((doc, i) => {
                const src = 'data:' + doc.contentType + ';base64,' + doc.data;
                return doc.contentType === 'application/pdf' ? (
                  <a key={i} className="block text-indigo-700 underline" download={'document-' + (i + 1) + '.pdf'} href={src}>
                    Download document {i + 1} (PDF)
                  </a>
                ) : <img key={i} src={src} alt={'Verification document ' + (i + 1)} className="mx-auto max-w-full rounded-lg" />;
              })}
              {account.reviews.map((review, i) => (
                <div key={i} className="space-y-1 border-t pt-3">
                  <StatusBadge status={review.decision} />
                  <p>Reviewed {new Date(review.reviewedAt).toLocaleString()} · Reviewer {review.reviewer}</p>
                  {review.reason && <p>{review.reason}</p>}
                </div>
              ))}
              {account.status === 'pending' && account.documents.length > 0 && (
                <div className="flex justify-end gap-3">
                  <button className={button + ' text-red-700'} onClick={() => setDecision('rejected')}>Reject</button>
                  <button className={primary} onClick={() => setDecision('verified')}>Approve</button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </dialog>
  );
}

export function AccountVerification({ role }: { role: Role }) {
  const label = role === 'agent' ? 'Agent' : 'Owner';
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState('');
  const [notice, setNotice] = useState('');
  const { data, feedback, refresh } = useVerification<Queue>(role, '?page=' + page + '&' + filters);
  const accounts = (role === 'agent' ? data?.agents : data?.owners) ?? [];
  useEffect(() => {
    if (data && page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages));
  }, [data, page]);

  return (
    <div className="space-y-6 text-sm text-slate-900">
      <h1 className="text-2xl font-bold">{label} Verification</h1>
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title={'Total ' + role + 's'} value={data.counts.total} subtitle="Includes accounts without submissions" icon={<Users size={20} />} />
          <StatCard title="Pending" value={data.counts.pending} icon={<Clock size={20} />} />
          <StatCard title="Verified" value={data.counts.verified} icon={<ShieldCheck size={20} />} />
          <StatCard title="Rejected" value={data.counts.rejected} icon={<XCircle size={20} />} />
        </div>
      )}
      <form className="flex flex-wrap gap-3" onSubmit={event => {
        event.preventDefault();
        const params = new URLSearchParams();
        new FormData(event.currentTarget).forEach((value, key) => {
          if (String(value).trim()) params.set(key, String(value).trim());
        });
        setFilters(params.toString());
        setPage(1);
        setNotice('');
        refresh();
      }} onReset={() => { setFilters(''); setPage(1); setNotice(''); }}>
        <input type="search" name="search" aria-label={'Search ' + role + 's'} placeholder="Search by name or email" maxLength={100} className={button + ' flex-1'} />
        <select className={button} name="status" aria-label="Verification status">
          <option value="">All {role}s</option>
          <option value="pending">Pending</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
          <option value="not_submitted">Not submitted</option>
        </select>
        <button className={primary}>Search</button>
        <button type="reset" className={button}>Reset</button>
      </form>
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        {!data ? feedback : !accounts.length ? <p role="status">No matching {role}s.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left">
              <thead className="text-slate-500"><tr>
                {[label, 'Email', 'Submitted', 'Status', 'Action'].map(label =>
                  <th key={label} className="px-3 py-2 font-medium">{label}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map(account => (
                  <tr key={account.id}>
                    <td className="px-3 py-4 font-medium">{account.name}</td>
                    <td className="px-3">{account.email}</td>
                    <td className="px-3">{account.submittedAt ? new Date(account.submittedAt).toLocaleDateString() : '—'}</td>
                    <td className="px-3"><StatusBadge status={account.status} /></td>
                    <td className="px-3"><button className="font-medium text-indigo-700" onClick={() => { setSelected(account.id); setNotice(''); }}>
                      {account.status === 'pending' ? 'Review' : 'Details'}
                    </button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.totalPages > 1 && (
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
            {data.total} {role}s · Page {page} of {data.totalPages}
            <button className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button className={button} disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </section>
      {selected && <Review role={role} id={selected} close={() => setSelected('')} saved={decision => {
        setSelected('');
        setNotice(decision === 'verified' ? label + ' verified.' : 'Verification rejected.');
        refresh();
      }} />}
    </div>
  );
}
