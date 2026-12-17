import { useState } from 'react';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { apiFetch } from '../../services/api';
import type { User } from '../../types';
import { useAdminData } from './useAdminData';

type Tenant = User & { isActive: boolean; suspendedAt?: string };
type Directory = { users: Tenant[]; totalPages: number; total: number };
type Note = { actor: string; note?: string; at: string };
type Issue = {
  _id: string; subject: string; category: string; message: string; createdAt: string;
  status: 'sent' | 'acknowledged' | 'resolved';
  supportHistory?: (Note & { previousStatus: string; status: string })[];
};
type PropertyRef = { title: string } | null;
type HistoryItem = { _id: string; status: string; createdAt: string } & (
  { property: PropertyRef; visitDate: string; timeSlot: string } |
  { interestedProperty?: PropertyRef; source: string }
);
const tabs = { issues: 'Support issues', bookings: 'Visit bookings', enquiries: 'Enquiries', notes: 'Internal notes' };
type Section = keyof typeof tabs;
type Details = { tenant: Tenant; hasMore: boolean } & (
  { section: 'issues'; items: Issue[] } | { section: 'notes'; items: Note[] } |
  { section: 'bookings' | 'enquiries'; items: HistoryItem[] }
);
const control = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50';
const primary = 'rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white disabled:opacity-50';
const date = (value: string) => new Date(value).toLocaleString();

function AccountBadge({ tenant }: { tenant: Tenant }) {
  return <StatusBadge status={tenant.isActive ? 'active' : tenant.suspendedAt ? 'suspended' : 'inactive'} />;
}

function Pages({ page, more, change }: { page: number; more: boolean; change: (page: number) => void }) {
  if (page === 1 && !more) return null;
  return (
    <div className="mt-4 flex items-center justify-end gap-3">
      Page {page}
      <button className={control} disabled={page === 1} onClick={() => change(page - 1)}>Previous</button>
      <button className={control} disabled={!more} onClick={() => change(page + 1)}>Next</button>
    </div>
  );
}

function SupportCase({ id, back }: { id: string; back: () => void }) {
  const [section, setSection] = useState<Section>('issues');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const base = '/admin/tenant-support/' + id;
  const { data, feedback, refresh } = useAdminData<Details>(base + '?section=' + section + '&page=' + page);
  const tenant = data?.tenant;

  async function save(form: HTMLFormElement, issue?: Issue) {
    const values = new FormData(form);
    const note = String(values.get('note') ?? '').trim();
    const status = values.get('status');
    setError('');
    setNotice('');
    if ((!issue || status === 'resolved') && !note) {
      setError(issue ? 'Enter a resolution note.' : 'Enter an internal note.');
      return;
    }
    setBusy(true);
    try {
      const result = await apiFetch<{ message: string }>(base + (issue ? '/issues/' + issue._id : '/notes'), {
        method: issue ? 'PATCH' : 'POST',
        body: JSON.stringify({ note, status: status ?? undefined, previousStatus: issue?.status }),
      });
      setNotice(result.message);
      if (!issue) setPage(1);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save changes.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <button className="font-medium text-indigo-700" disabled={busy} onClick={back}>← Tenant directory</button>
      {tenant && (
        <div className="space-y-2 break-words rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold">{tenant.name}</h2><AccountBadge tenant={tenant} />
          </div>
          <p>{[tenant.email, tenant.phone].filter(Boolean).join(' · ')}</p>
          {tenant.createdAt && <p>Registered {date(tenant.createdAt)}</p>}
          {tenant.suspendedAt && <p>Suspended {date(tenant.suspendedAt)}</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(tabs) as Section[]).map(key => (
          <button key={key} className={section === key ? primary : control} aria-pressed={section === key}
            disabled={busy} onClick={() => { setSection(key); setPage(1); setNotice(''); setError(''); }}>{tabs[key]}</button>
        ))}
        <button className={control} disabled={busy} onClick={() => { setError(''); refresh(); }}>Refresh</button>
      </div>
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!data ? feedback : (
        <fieldset className="min-w-0 space-y-4" disabled={busy}>
          {data.section === 'notes' && (
            <form className="space-y-2" onSubmit={e => { e.preventDefault(); void save(e.currentTarget); }}>
              <label className="grid gap-1">Internal note · Admins only
                <textarea className={control} name="note" maxLength={1000} rows={3} required />
              </label>
              <button className={primary}>Add note</button>
            </form>
          )}
          {(data.section === 'bookings' || data.section === 'enquiries') && (
            <p className="text-slate-600">{data.section === 'bookings' ? 'Property visits' : 'Agent leads'} matched by the tenant’s current email.</p>
          )}
          {!data.items.length && <p role="status">No {tabs[data.section].toLowerCase()} found.</p>}
          {data.section === 'issues' ? data.items.map(issue => (
            <article key={issue._id} className="space-y-3 break-words rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="font-semibold">{issue.subject}</h3><StatusBadge status={issue.status} />
              </div>
              <p className="text-xs text-slate-500">{issue.category} · {date(issue.createdAt)}</p>
              <p className="whitespace-pre-wrap">{issue.message}</p>
              <form className="space-y-2 border-t pt-3" onSubmit={e => { e.preventDefault(); void save(e.currentTarget, issue); }}>
                <label className="grid gap-1">Internal note · Required to resolve
                  <textarea className={control} rows={2} name="note" maxLength={1000} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <select className={control} name="status" aria-label="New issue status">
                    {issue.status !== 'acknowledged' && <option value="acknowledged">{issue.status === 'resolved' ? 'Reopen' : 'Acknowledge'}</option>}
                    {issue.status !== 'resolved' && <option value="resolved">Resolve</option>}
                  </select>
                  <button className={primary}>Update issue</button>
                </div>
              </form>
              {!!issue.supportHistory?.length && (
                <details>
                  <summary className="cursor-pointer font-medium">Admin history</summary>
                  {issue.supportHistory.map((entry, index) => (
                    <div key={index} className="mt-2 rounded-lg bg-slate-50 p-3">
                      <p>{entry.previousStatus} → {entry.status} · {date(entry.at)} · Admin {entry.actor}</p>
                      {entry.note && <p className="mt-1 whitespace-pre-wrap">{entry.note}</p>}
                    </div>
                  ))}
                </details>
              )}
            </article>
          )) : data.section === 'notes' ? data.items.map((entry, index) => (
            <article key={index} className="space-y-2 break-words rounded-xl border bg-white p-4">
              <p className="text-xs text-slate-500">{date(entry.at)} · Admin {entry.actor}</p>
              <p className="whitespace-pre-wrap">{entry.note}</p>
            </article>
          )) : data.items.map(item => (
            <article key={item._id} className="space-y-2 rounded-xl border bg-white p-4">
              <StatusBadge status={item.status.toLowerCase()} />
              {'visitDate' in item ? (
                <p>{item.property?.title || 'Property unavailable'} · {new Date(item.visitDate).toLocaleDateString(undefined, { timeZone: 'UTC' })} · {item.timeSlot}</p>
              ) : <p>{item.interestedProperty?.title || 'No linked property'} · {item.source}</p>}
              <p className="text-xs text-slate-500">{item._id} · Created {date(item.createdAt)}</p>
            </article>
          ))}
          <Pages page={page} more={data.hasMore} change={setPage} />
        </fieldset>
      )}
    </div>
  );
}

export function TenantSupport() {
  const [selected, setSelected] = useState('');
  const [filters, setFilters] = useState('');
  const [page, setPage] = useState(1);
  const { data, feedback } = useAdminData<Directory>('/admin/users?role=tenant&page=' + page + '&' + filters);
  return (
    <div className="space-y-6 text-sm text-slate-900">
      <h1 className="text-2xl font-bold">Tenant Support</h1>
      {selected && <SupportCase id={selected} back={() => setSelected('')} />}
      <div hidden={!!selected} className="space-y-5">
        <form className="flex flex-wrap gap-3" onSubmit={event => {
          event.preventDefault();
          const params = new URLSearchParams();
          new FormData(event.currentTarget).forEach((value, key) => {
            if (String(value).trim()) params.set(key, String(value).trim());
          });
          setFilters(params.toString());
          setPage(1);
        }} onReset={() => { setFilters(''); setPage(1); }}>
          <input className={control + ' flex-1'} type="search" name="search" placeholder="Search by name or email" aria-label="Search tenants" maxLength={100} />
          <select className={control} name="status" aria-label="Account status">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </select>
          <button className={primary}>Search</button>
          <button className={control} type="reset">Reset</button>
        </form>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {!data ? feedback : !data.users.length ? <p role="status">No tenants found.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left">
                <thead><tr>{['Tenant', 'Email', 'Status', 'Support'].map(label =>
                  <th key={label} className="px-3 py-2 font-medium text-slate-500">{label}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.users.map(user => (
                    <tr key={user.id}>
                      <td className="px-3 py-4 font-medium">{user.name}</td>
                      <td className="px-3">{user.email}</td>
                      <td className="px-3"><AccountBadge tenant={user} /></td>
                      <td className="px-3"><button className="font-medium text-indigo-700" onClick={() => setSelected(user.id)}>View support</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data && <Pages page={page} more={page < data.totalPages} change={setPage} />}
        </section>
      </div>
    </div>
  );
}
