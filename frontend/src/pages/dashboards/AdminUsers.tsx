import { useEffect, useRef, useState } from 'react';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';
import type { User } from '../../types';

type Account = User & { isActive: boolean; suspendedAt?: string };
type Roles = { roles: User['role'][]; permissions: Record<User['role'], string[]> };
function accountStatus(user: Account) {
  return user.isActive ? 'active' : user.suspendedAt ? 'suspended' : 'inactive';
}
type Result = { users: Account[]; total: number; page: number; totalPages: number };
const control = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50';

function useAdminData<T>(path: string | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return;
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
  return { data, feedback, refresh: () => setAttempt(n => n + 1) };
}

function PermissionMatrix({ access }: { access: Roles }) {
  const permissions = [...new Set(access.roles.flatMap(role => access.permissions[role]))].sort();
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-center text-sm">
        <thead><tr className="bg-slate-50">
          <th scope="col" className="p-3 text-left">Permission</th>
          {access.roles.map(role => <th scope="col" key={role} className="p-3 capitalize">{role}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-slate-100">
          {permissions.map(permission => (
            <tr key={permission}>
              <th scope="row" className="p-2 text-left font-medium capitalize">{permission.replace(':', ' / ').replace(/_/g, ' ')}</th>
              {access.roles.map(role => (
                <td key={role}>{access.permissions[role].includes(permission)
                  ? <span className="text-emerald-700">Yes</span> : <span className="text-slate-500">No</span>}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UserDetails({ id, close, saved, access }: {
  id: string; close: () => void; saved: (created: boolean, message?: string) => void; access?: Roles;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { user: admin } = useAuth();
  const [suspending, setSuspending] = useState(false);
  const [newRole, setNewRole] = useState('');
  const [confirmingRole, setConfirmingRole] = useState(false);
  const [reason, setReason] = useState('');
  const creating = id === 'new';
  const [editing, setEditing] = useState(creating);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { data, feedback } = useAdminData<{ user: Account }>(creating ? null : '/admin/users/' + id);
  const user = data?.user;
  async function changeRole() {
    if (!user || !newRole || saving) return;
    setError('');
    setSaving(true);
    try {
      await apiFetch('/admin/users/' + id + '/role', {
        method: 'PATCH', body: JSON.stringify({ previousRole: user.role, role: newRole }),
      });
      saved(false, user.name + ' now has the ' + newRole + ' role.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
      setSaving(false);
    }
  }
  async function updateStatus(action: 'activate' | 'suspend' | 'restore') {
    if (saving || (action === 'suspend' && !reason.trim())) return;
    setSaving(true);
    setError('');
    try {
      await apiFetch('/admin/users/' + id + '/status', {
        method: 'PATCH',
        body: JSON.stringify({ action, reason: action === 'suspend' ? reason.trim() : undefined }),
      });
      const messages = { activate: 'Account activated.', suspend: 'Account suspended.', restore: 'Account restored.' };
      saved(false, messages[action]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update account status.');
      setSaving(false);
    }
  }
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} onClose={close} onCancel={event => { if (saving) event.preventDefault(); }} aria-labelledby="details-title"
      className="m-auto w-full max-w-md rounded-xl p-6 shadow-lg backdrop:bg-slate-900/40">
      <div className="flex items-center justify-between">
        <h2 id="details-title" className="text-lg font-semibold">{creating ? 'Add User' : editing ? 'Edit user' : suspending ? 'Suspend account?' : 'User details'}</h2>
        <button disabled={saving} className={control} onClick={() => dialog.current?.close()}>Close</button>
      </div>
      {editing ? (
        <form className="mt-4 space-y-4 text-sm" onSubmit={async event => {
          event.preventDefault();
          const values = Object.fromEntries(new FormData(event.currentTarget));
          const phone = String(values.phone).trim();
          if (String(values.name).trim().length < 2) {
            setError('Enter a name with at least two characters.');
            return;
          }
          if (phone && (!/^[+\d\s()-]{7,20}$/.test(phone) || phone.replace(/\D/g, '').length < 7)) {
            setError('Enter a phone number with at least seven digits.');
            return;
          }
          setSaving(true);
          setError('');
          try {
            await apiFetch(creating ? '/admin/users' : '/admin/users/' + id, {
              method: creating ? 'POST' : 'PATCH', body: JSON.stringify(values),
            });
            saved(creating);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to save user.');
            setSaving(false);
          }
        }}>
          <fieldset disabled={saving} className="space-y-3">
            <label className="grid gap-1">Name
              <input className={control} name="name" required minLength={2} maxLength={100} defaultValue={user?.name} />
            </label>
            <label className="grid gap-1">Email
              <input className={control} name="email" required type="email" maxLength={254}
                disabled={user?.role === 'admin'} defaultValue={user?.email} />
            </label>
            <label className="grid gap-1">Phone (optional)
              <input className={control} name="phone" type="tel" maxLength={20} defaultValue={user?.phone} />
            </label>
            {creating ? (
              <>
                <label className="grid gap-1">Role
                  <select className={control} name="role" required>
                    <option value="tenant">Tenant</option>
                    <option value="owner">Owner</option>
                    <option value="agent">Agent</option>
                  </select>
                </label>
                <p className="text-amber-800">Password setup requires Forgot Password. Email delivery is not configured, so the user cannot sign in yet.</p>
              </>
            ) : <p className="text-slate-600">Role: {user?.role}. {user?.role === 'admin' ? 'Admin email is read-only.' : 'Changing email signs the user out and invalidates reset links.'}</p>}
          </fieldset>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white disabled:opacity-50">
            {saving ? 'Saving...' : creating ? 'Create user' : 'Save changes'}
          </button>
        </form>
      ) : user ? (
        <>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-3 break-words text-sm text-slate-600">
          <dt>Name</dt><dd>{user.name}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>Role</dt><dd className="capitalize">{user.role}</dd>
          <dt>Status</dt><dd><StatusBadge status={accountStatus(user)} /></dd>
          <dt>Registered</dt><dd>{user.createdAt ? new Date(user.createdAt).toLocaleString() : 'Unavailable'}</dd>
          <dt>Phone</dt><dd>{user.phone || 'Unavailable'}</dd>
          <dt>Last login</dt><dd>{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Unavailable'}</dd>
        </dl>
        {confirmingRole ? (
          <div className="mt-5 space-y-3 text-sm">
            <h3 className="font-semibold">Change {user.name}’s role from {user.role} to {newRole}?</h3>
            <p>This signs the user out and invalidates password reset links.</p>
            {newRole === 'admin' && <p className="text-amber-800">This grants full administrator access, including permission to manage other users.</p>}
            <div className="flex gap-2">
              <button className={control} disabled={saving} onClick={() => { setConfirmingRole(false); setError(''); }}>Cancel</button>
              <button className="rounded-lg bg-indigo-600 px-3 py-2 text-white disabled:opacity-50" disabled={saving} onClick={changeRole}>
                {saving ? 'Saving...' : 'Confirm role change'}
              </button>
            </div>
          </div>
        ) : suspending ? (
          <div className="mt-5 space-y-3 text-sm">
            <p>This will revoke current sessions and block sign-in until access is restored.</p>
            <label className="grid gap-1">Suspension reason (required)
              <textarea autoFocus required rows={3} maxLength={1000} disabled={saving} className={control}
                value={reason} onChange={event => setReason(event.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button className={control} disabled={saving}
                onClick={() => { setSuspending(false); setReason(''); setError(''); }}>Cancel</button>
              <button disabled={saving || !reason.trim()} onClick={() => updateStatus('suspend')}
                className="rounded-lg bg-red-700 px-3 py-2 text-white disabled:opacity-50">
                {saving ? 'Suspending...' : 'Confirm suspension'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap gap-2">
            {access && admin?.id !== user.id && (
              <div className="flex w-full flex-wrap gap-2 border-t border-slate-200 py-3">
                <select aria-label="New role" className={control + ' flex-1 capitalize'} disabled={saving}
                  value={newRole} onChange={event => setNewRole(event.target.value)}>
                  <option value="">Select new role</option>
                  {access.roles.filter(role => role !== user.role).map(role => <option key={role} value={role}>{role}</option>)}
                </select>
                <button className={control + ' text-indigo-700'} disabled={!newRole || saving}
                  onClick={() => { setError(''); setConfirmingRole(true); }}>Change role</button>
              </div>
            )}
            <button className={control} disabled={saving} onClick={() => { setError(''); setEditing(true); }}>Edit user</button>
            {user.isActive ? (
              admin?.id !== user.id && <button className={control + ' text-red-700'}
                onClick={() => setSuspending(true)}>Suspend</button>
            ) : (
              <button className={control + ' text-indigo-700'} disabled={saving}
                onClick={() => updateStatus(user.suspendedAt ? 'restore' : 'activate')}>
                {saving ? 'Saving...' : user.suspendedAt ? 'Restore' : 'Activate'}
              </button>
            )}
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        </>
      ) : feedback}
    </dialog>
  );
}

export function AdminUsers() {
  const { data: access, feedback: roleFeedback } = useAdminData<Roles>('/admin/users/roles');
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState('');
  const [notice, setNotice] = useState('');
  const { data, feedback, refresh } = useAdminData<Result>('/admin/users?page=' + page + '&' + filters);
  useEffect(() => {
    if (data && page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages));
  }, [data, page]);

  return (
    <div className="space-y-6 text-sm text-slate-900">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">User Management</h1>
        <button className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white"
          onClick={() => { setNotice(''); setSelected('new'); }}>Add User</button>
      </div>
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      <details className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <summary className="cursor-pointer text-base font-semibold">Role and Permission Management</summary>
        <p className="mt-2 text-slate-600">Select View in the directory to change a user’s role. The matrix shows the permissions assigned to each role.</p>
        {access ? <PermissionMatrix access={access} /> : roleFeedback}
      </details>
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
          <option value="suspended">Suspended</option>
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
                        <td className="px-3"><StatusBadge status={accountStatus(user)} /></td>
                        <td className="px-3">{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Unavailable'}</td>
                        <td className="px-3">
                          <button className="font-medium text-indigo-600" aria-label={'View ' + user.name}
                            onClick={() => { setNotice(''); setSelected(user.id); }}>View</button>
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
      {selected && <UserDetails id={selected} access={access} close={() => setSelected('')} saved={(created, message) => {
        setSelected('');
        setNotice(message ?? (created ? 'User created. Password setup is pending email delivery.' : 'User details updated.'));
        if (created) setPage(1);
        refresh();
      }} />}
    </div>
  );
}
