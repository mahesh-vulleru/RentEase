import { useEffect, useRef, useState } from 'react';
import { CheckCircle, Clock, Eye, Flag } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { apiFetch } from '../../services/api';
import { useAdminData } from './useAdminData';
import type { Property } from '../../types';

const endpoint = '/admin/properties/reports';
const control = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50';
const primary = 'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50';
const labels = { review: 'Mark reviewed', resolve: 'Resolve report', dismiss: 'Dismiss report', hide: 'Hide listing', restore: 'Restore listing' };
type Action = keyof typeof labels;
type Status = 'pending' | 'reviewed' | 'resolved';
type Report = {
  _id: string; propertyId: string; title: string; owner?: string; address: Property['address'];
  reason: string; reportedAt: string; status: Status; listingStatus: string; heldBy?: string;
  history: { action: Action; actor: string; at: string; reason?: string }[];
};
type Results = { reports: Report[]; counts: Record<Status | 'total', number>; total: number; totalPages: number };

function ReportDetails({ report, close, saved }: { report: Report; close: () => void; saved: (action: Action) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<Action>();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  const actions: Action[] = [];
  if (report.status === 'pending') actions.push('review');
  if (report.heldBy === report._id) actions.push('restore');
  if (report.status !== 'resolved') {
    if (!report.heldBy && ['available', 'rented', 'maintenance'].includes(report.listingStatus)) actions.push('hide');
    actions.push('resolve');
    if (report.heldBy !== report._id) actions.push('dismiss');
  }

  async function confirm() {
    if (!action || saving || (action === 'dismiss' && !reason.trim())) return;
    setSaving(true);
    setError('');
    try {
      await apiFetch(endpoint + '/' + report._id, {
        method: 'PATCH',
        body: JSON.stringify({ propertyId: report.propertyId, action, previousStatus: report.status, reason: reason.trim() }),
      });
      saved(action);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update the report.');
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} onClose={close} onCancel={e => { if (saving) e.preventDefault(); }} aria-labelledby="report-title"
      className="m-auto w-full max-w-xl rounded-xl p-6 text-sm shadow-lg backdrop:bg-slate-900/40">
      <div className="space-y-4 break-words text-slate-700">
        <div className="flex items-center justify-between gap-3">
          <h2 id="report-title" className="min-w-0 text-lg font-semibold text-slate-900">{report.title}</h2>
          <button disabled={saving} className={control} onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <div className="space-y-1">
          <p>{[report.address.street, report.address.city, report.address.state].filter(Boolean).join(', ')}</p>
          <p>Owner: {report.owner || 'Unavailable'}</p>
          <p>Listing: {report.heldBy ? 'Hidden by admin' : report.listingStatus}</p>
        </div>
        <div className="space-y-2 rounded-lg bg-slate-50 p-4">
          <StatusBadge status={report.status} />
          <p>Reported {new Date(report.reportedAt).toLocaleString()}</p>
          <p className="whitespace-pre-wrap">{report.reason}</p>
        </div>
        {action ? (
          <>
            <h3 className="font-semibold">{labels[action]}?</h3>
            {action === 'hide' && <p>The listing will be archived and removed from public search.</p>}
            {action === 'restore' && <p>The listing will return to its previous status and availability.</p>}
            {action === 'resolve' && report.heldBy && <p>Resolving this report leaves the listing hidden.</p>}
            {action === 'dismiss' && <p>This marks the report as resolved with a dismissal recorded in its history.</p>}
            <label className="grid gap-1">{action === 'dismiss' ? 'Dismissal reason (required)' : 'Admin note (optional)'}
              <textarea rows={3} maxLength={1000} disabled={saving} className={control} value={reason}
                required={action === 'dismiss'} onChange={event => setReason(event.target.value)} />
            </label>
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button disabled={saving} className={control} onClick={() => { setAction(undefined); setReason(''); setError(''); }}>Cancel</button>
              <button className={primary} disabled={saving || (action === 'dismiss' && !reason.trim())} onClick={confirm}>
                {saving ? 'Saving...' : 'Confirm'}
              </button>
            </div>
          </>
        ) : (
          <>
            <h3 className="font-semibold">Admin history</h3>
            {!report.history?.length && <p>No actions recorded.</p>}
            {report.history?.map((entry, index) => (
              <div key={index} className="border-l-2 border-indigo-200 pl-3">
                <p className="font-medium">{labels[entry.action]}</p>
                <p className="text-xs text-slate-500">{new Date(entry.at).toLocaleString()} · Admin {entry.actor}</p>
                {entry.reason && <p>{entry.reason}</p>}
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {actions.map(key => <button className={control} key={key} onClick={() => setAction(key)}>{labels[key]}</button>)}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

export function FlaggedProperties() {
  const [selected, setSelected] = useState<Report>();
  const [filters, setFilters] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const { data, feedback, refresh } = useAdminData<Results>(endpoint + '?page=' + page + '&' + filters);
  useEffect(() => {
    if (data && page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages));
  }, [data, page]);

  return (
    <div className="space-y-6 text-sm text-slate-900">
      <h1 className="text-2xl font-bold">Flagged Properties</h1>
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Total reports" value={data.counts.total} icon={<Flag size={20} />} />
          <StatCard title="Pending" value={data.counts.pending} icon={<Clock size={20} />} />
          <StatCard title="Reviewed" value={data.counts.reviewed} icon={<Eye size={20} />} />
          <StatCard title="Resolved" value={data.counts.resolved} icon={<CheckCircle size={20} />} />
        </div>
      )}
      <form className="flex flex-wrap gap-3" onSubmit={event => {
        event.preventDefault();
        const params = new URLSearchParams();
        new FormData(event.currentTarget).forEach((value, key) => {
          if (String(value).trim()) params.set(key, String(value).trim());
        });
        setPage(1);
        setFilters(params.toString());
        setNotice('');
        refresh();
      }} onReset={() => { setPage(1); setFilters(''); setNotice(''); }}>
        <input type="search" className={control + ' flex-1'} aria-label="Search reports" placeholder="Property, owner or reason" name="search" maxLength={100} />
        <select className={control} name="status" aria-label="Report status">
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="reviewed">Reviewed</option>
          <option value="resolved">Resolved</option>
        </select>
        <button className={primary}>Search</button>
        <button type="reset" className={control}>Reset</button>
      </form>
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        {!data ? feedback : !data.reports.length ? <p role="status">No reports found.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead><tr>{['Property', 'Owner', 'Report reason', 'Reported', 'Status', 'Action'].map(title =>
                <th key={title} className="px-3 py-2 font-medium text-slate-500">{title}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.reports.map(report => (
                  <tr key={report._id}>
                    <td className="min-w-32 px-3 py-4 font-medium">{report.title}
                      {report.heldBy && <p className="text-xs text-amber-700">Hidden</p>}
                    </td>
                    <td className="px-3">{report.owner || 'Unavailable'}</td>
                    <td className="max-w-64 truncate px-3">{report.reason}</td>
                    <td className="px-3">{new Date(report.reportedAt).toLocaleDateString()}</td>
                    <td className="px-3"><StatusBadge status={report.status} /></td>
                    <td className="px-3"><button className="font-medium text-indigo-700"
                      onClick={() => { setSelected(report); setNotice(''); }}>Details</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.totalPages > 1 && (
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
            {data.total} reports · Page {page} of {data.totalPages}
            <button className={control} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button className={control} disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </section>
      {selected && <ReportDetails report={selected} close={() => setSelected(undefined)} saved={action => {
        setSelected(undefined);
        setNotice(labels[action] + ' — saved.');
        refresh();
      }} />}
    </div>
  );
}
