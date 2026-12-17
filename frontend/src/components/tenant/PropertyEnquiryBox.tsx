import { FormEvent, useCallback, useEffect, useState } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';
import { StatusBadge } from '../shared/StatusBadge';

interface EnquiryItem {
  _id: string;
  status: string;
  notes?: string;
  createdAt?: string;
  interestedProperty?: { _id?: string; title?: string };
  agent?: { name?: string; email?: string };
}

export function PropertyEnquiryBox({ propertyId }: { propertyId: string }) {
  const { user, token } = useAuth();
  const [enquiries, setEnquiries] = useState<EnquiryItem[]>([]);
  const [message, setMessage] = useState('');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const canEnquire = Boolean(token && user && (user.role === 'tenant' || user.role === 'admin'));

  const load = useCallback(async () => {
    if (!canEnquire) return;
    try {
      const res = await apiFetch<{ enquiries: EnquiryItem[] }>('/tenant/enquiries');
      setEnquiries(
        (res.enquiries ?? []).filter((e) => !e.interestedProperty?._id || e.interestedProperty._id === propertyId)
      );
    } catch {
      // Ignore offline
    }
  }, [canEnquire, propertyId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canEnquire) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (message.trim().length < 5) {
      setError('Please enter at least 5 characters for your enquiry.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/tenant/enquiries', {
        method: 'POST',
        body: JSON.stringify({
          propertyId,
          message: message.trim(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
        }),
      });
      setMessage('');
      setNotice(res.message);
      await load();
    } catch (err) {
      setError((err as Error).message || 'Unable to submit enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <MessageCircle className="h-5 w-5 text-indigo-600" />
        <h2 className="text-lg font-bold text-slate-900">Ask About This Property</h2>
      </div>

      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
      {notice && <p className="mt-2 text-xs text-emerald-600">{notice}</p>}

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <textarea
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ask about lease terms, utilities, pet policy, or tour availability..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none sm:col-span-2"
          />
          <div className="space-y-2">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Sending...' : 'Send Enquiry'}
            </button>
          </div>
        </div>
      </form>

      {enquiries.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Your Enquiries for This Listing
          </h3>
          <div className="mt-2 divide-y divide-slate-100 text-sm">
            {enquiries.map((eq) => (
              <div key={eq._id} className="flex items-center justify-between gap-2 py-2">
                <div>
                  <p className="text-slate-800">{eq.notes ?? 'Enquiry submitted'}</p>
                  {eq.agent?.name && (
                    <p className="text-xs text-slate-500">Assigned to: {eq.agent.name}</p>
                  )}
                </div>
                <StatusBadge status={eq.status.toLowerCase()} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
