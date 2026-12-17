import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Bell, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface NotificationPreferences {
  emailUpdates: boolean;
  applicationAlerts: boolean;
  paymentReminders: boolean;
  maintenanceUpdates: boolean;
  securityAlerts: boolean;
}

interface SecurityMeta {
  lastLoginAt: string | null;
  passwordChangedAt: string | null;
  sessionVersion: number;
}

const DEFAULT_PREFS: NotificationPreferences = {
  emailUpdates: true,
  applicationAlerts: true,
  paymentReminders: true,
  maintenanceUpdates: true,
  securityAlerts: true,
};

const PREFERENCE_LABELS: { key: keyof NotificationPreferences; label: string; desc: string }[] = [
  { key: 'emailUpdates', label: 'General Email Updates', desc: 'Property matches and platform notices' },
  { key: 'applicationAlerts', label: 'Application Status Alerts', desc: 'Updates when owners review your applications' },
  { key: 'paymentReminders', label: 'Rent Payment Reminders', desc: 'Upcoming due dates and payment confirmations' },
  { key: 'maintenanceUpdates', label: 'Maintenance Updates', desc: 'Progress updates on submitted repair requests' },
  { key: 'securityAlerts', label: 'Account Security Alerts', desc: 'Sign-ins, password changes, and session resets' },
];

export function TenantSettingsPage() {
  const { user, token, refreshToken } = useAuth();

  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_PREFS);
  const [security, setSecurity] = useState<SecurityMeta | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(Boolean(token));
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadSettings = useCallback(async () => {
    if (!token) {
      setLoadingSettings(false);
      return;
    }
    setLoadingSettings(true);
    try {
      const res = await apiFetch<{
        notificationPreferences: NotificationPreferences;
        security: SecurityMeta;
      }>('/users/settings');
      setPrefs({ ...DEFAULT_PREFS, ...res.notificationPreferences });
      setSecurity(res.security);
    } catch (err) {
      setError((err as Error).message || 'Unable to load account settings.');
    } finally {
      setLoadingSettings(false);
    }
  }, [token]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!token) {
      setSuccess('Notification preferences updated locally (demo session).');
      return;
    }

    setSavingPrefs(true);
    try {
      const res = await apiFetch<{
        message: string;
        notificationPreferences: NotificationPreferences;
      }>('/users/settings', {
        method: 'PUT',
        body: JSON.stringify({ notificationPreferences: prefs }),
      });
      setPrefs(res.notificationPreferences);
      setSuccess(res.message || 'Notification preferences saved.');
    } catch (err) {
      setError((err as Error).message || 'Unable to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!currentPassword) {
      setError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setError('New password must be at least 8 characters with at least one letter and one number.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('New password must be different from your current password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    if (!token) {
      setError('Password changes require a signed-in account.');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await apiFetch<{ message: string; token: string }>('/users/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.token) {
        refreshToken(res.token);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess(res.message || 'Password updated successfully.');
      await loadSettings();
    } catch (err) {
      setError((err as Error).message || 'Unable to change password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleRevokeSessions = async () => {
    if (!token) return;
    setError('');
    setSuccess('');
    setRevokingSessions(true);
    try {
      const res = await apiFetch<{ message: string; token: string; sessionVersion: number }>(
        '/users/revoke-sessions',
        { method: 'POST' }
      );
      if (res.token) refreshToken(res.token);
      setSecurity((prev) => (prev ? { ...prev, sessionVersion: res.sessionVersion } : prev));
      setSuccess(res.message || 'Signed out all other sessions.');
    } catch (err) {
      setError((err as Error).message || 'Unable to revoke other sessions.');
    } finally {
      setRevokingSessions(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Account Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your password, notification preferences, and account security.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
        >
          {success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSavePreferences}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Notification Preferences</h2>
          </div>

          {loadingSettings ? (
            <p className="mt-6 text-sm text-slate-500">Loading preferences...</p>
          ) : (
            <div className="mt-4 space-y-3">
              {PREFERENCE_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-slate-100 p-3 hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800">{item.label}</p>
                    <p className="text-xs text-slate-500">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs[item.key]}
                    onChange={(e) =>
                      setPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={savingPrefs || loadingSettings}
            className="mt-5 w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {savingPrefs ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>

        <div className="space-y-6">
          <form
            onSubmit={handleChangePassword}
            noValidate
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswords((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPasswords ? 'Hide' : 'Show'}
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="current-pw" className="block text-sm font-medium text-slate-700">
                  Current Password
                </label>
                <input
                  id="current-pw"
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-pw" className="block text-sm font-medium text-slate-700">
                  New Password
                </label>
                <input
                  id="new-pw"
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="8+ chars with a letter & number"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="confirm-new-pw" className="block text-sm font-medium text-slate-700">
                  Confirm New Password
                </label>
                <input
                  id="confirm-new-pw"
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={changingPassword}
              className="mt-5 w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {changingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <h2 className="text-base font-semibold text-slate-900">Account Security</h2>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Signed-in Email</dt>
                <dd className="font-medium text-slate-900">{user?.email ?? '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Last Sign-in</dt>
                <dd className="text-slate-700">
                  {security?.lastLoginAt ? new Date(security.lastLoginAt).toLocaleString() : 'Current session'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Password Updated</dt>
                <dd className="text-slate-700">
                  {security?.passwordChangedAt
                    ? new Date(security.passwordChangedAt).toLocaleDateString()
                    : 'Not changed recently'}
                </dd>
              </div>
            </dl>
            <button
              type="button"
              disabled={revokingSessions || !token}
              onClick={() => void handleRevokeSessions()}
              className="mt-4 w-full rounded-lg border border-rose-200 bg-rose-50 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {revokingSessions ? 'Signing Out Other Devices...' : 'Sign Out All Other Devices'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
