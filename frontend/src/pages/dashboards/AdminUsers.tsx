import { useEffect, useRef, useState } from 'react';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { apiFetch } from '../../services/api';
import type { User } from '../../types';

type Account = User & { isActive: boolean };
type Result = { users: Account[]; total: number; page: number; totalPages: number };
const control = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50';

function useAdminData<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError('');
    apiFetch<T>(path, { signal: controller.signal })
      .then(result => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err.message || 'Unable to load users.');
      });
    return () => controller.abort();
  }, [path, attempt]);

  const feedback = error ? (
    <p role="alert" className="py-4 text-red-700">
      {error} <button className="underline" onClick={() => setAttempt(n => n + 1)}>Retry</button>
    </p>
  ) : <p role="status" className="py-4 text-slate-500">Loading...</p>;
  return { data, feedback };
}

function UserDetails({ id, close }: { id: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { data, feedback } = useAdminData<{ user: Account }>('/admin/users/' + id);
  const user = data?.user;
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} onClose={close} aria-labelledby="details-title"
      className="m-auto w-full max-w-md rounded-xl p-6 shadow-lg backdrop:bg-slate-900/40">
      <div className="flex items-center justify-between">
        <h2 id="details-title" className="text-lg font-semibold">User details</h2>
        <button className={control} onClick={() => dialog.current?.close()}>Close</button>
      </div>
      {user ? (
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-3 break-words text-sm text-slate-600">
          <dt>Name</dt><dd>{user.name}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>Role</dt><dd className="capitalize">{user.role}</dd>
          <dt>Status</dt><dd><StatusBadge status={user.isActive ? 'active' : 'inactive'} /></dd>
          <dt>Registered</dt><dd>{user.createdAt ? new Date(user.createdAt).toLocaleString() : 'Unavailable'}</dd>
          <dt>Phone</dt><dd>{user.phone || 'Unavailable'}</dd>
          <dt>Last login</dt><dd>{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Unavailable'}</dd>
        </dl>
      ) : feedback}
    </dialog>
  );
}

export function AdminUsers() {
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState('');
  const { data, feedback } = useAdminData<Result>('/admin/users?page=' + page + '&' + filters);

  return (
    <div className="space-y-6 text-sm text-slate-900">
      <h1 className="text-2xl font-bold">User Management</h1>
      <form className="flex flex-wrap gap-3" onSubmit={event => {
        event.preventDefault();
        const params = new URLSearchParams();
        new FormData(event.currentTarget).forEach((value, key) => {
          if (String(value).trim()) params.set(key, String(value).trim());
        });
        setFilters(params.toString());
        setPage(1);
      }} onReset={() => { setFilters(''); setPage(1); }}>
        <input className={control + ' flex-1'} type="search" name="search" maxLength={100}
          aria-label="Search by name or email" placeholder="Search by name or email" />
        <select className={control} name="role" aria-label="Role">
          <option value="">All roles</option>
          <option value="tenant">Tenant</option>
          <option value="owner">Owner</option>
          <option value="agent">Agent</option>
          <option value="admin">Admin</option>
        </select>
        <select className={control} name="status" aria-label="Account status">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <button className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white">Search</button>
        <button className={control} type="reset">Reset</button>
      </form>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        {!data ? feedback : (
          <>
            {data.users.length === 0 ? <p role="status">No users found.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-left">
                  <thead className="text-slate-500">
                    <tr>{['Name', 'Email', 'Role', 'Status', 'Registered', 'Details'].map(title =>
                      <th key={title} className="px-3 py-2 font-medium">{title}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.users.map(user => (
                      <tr key={user.id}>
                        <td className="px-3 py-4 font-medium">{user.name}</td>
                        <td className="px-3">{user.email}</td>
                        <td className="px-3 capitalize">{user.role}</td>
                        <td className="px-3"><StatusBadge status={user.isActive ? 'active' : 'inactive'} /></td>
                        <td className="px-3">{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Unavailable'}</td>
                        <td className="px-3">
                          <button className="font-medium text-indigo-600" aria-label={'View ' + user.name}
                            onClick={() => setSelected(user.id)}>View</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {(data.totalPages > 1 || page > 1) && (
              <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
                <span>{data.total} users · Page {data.page} of {data.totalPages}</span>
                <button className={control} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                <button className={control} disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
              </div>
            )}
          </>
        )}
      </section>
      {selected && <UserDetails id={selected} close={() => setSelected('')} />}
    </div>
  );
}
