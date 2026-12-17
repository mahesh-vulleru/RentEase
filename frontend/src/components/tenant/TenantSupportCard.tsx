import { FormEvent, useEffect, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';
import { StatusBadge } from '../shared/StatusBadge';

interface MessageItem {
  _id: string;
  subject: string;
  category: string;
  message: string;
  status: string;
  createdAt?: string;
}

export function TenantSupportCard() {
  const { token } = useAuth();
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('general');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{ messages: MessageItem[] }>('/tenant/messages');
      setMessages(res.messages ?? []);
    } catch {
      // Ignore offline
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (subject.trim().length < 3) {
      setError('Subject must be at least 3 characters.');
      return;
    }
    if (message.trim().length < 5) {
      setError('Message must be at least 5 characters.');
      return;
    }
    setSending(true);
    try {
      const res = await apiFetch<{ message: string }>('/tenant/messages', {
        method: 'POST',
        body: JSON.stringify({ subject: subject.trim(), category, message: message.trim() }),
      });
      setSubject('');
      setMessage('');
      setNotice(res.message);
      await load();
    } catch (err) {
      setError((err as Error).message || 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  if (!token) return null;

  return (
    <div className="grid gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-2">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">Contact Owner / Support</h2>
        </div>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        {notice && <p className="text-xs text-emerald-600">{notice}</p>}
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none sm:col-span-2"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="general">General</option>
            <option value="lease">Lease</option>
            <option value="payment">Payment</option>
            <option value="maintenance">Maintenance</option>
          </select>
        </div>
        <textarea
          rows={2}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Write your question or request..."
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" />
          {sending ? 'Sending...' : 'Send Message'}
        </button>
      </form>

      <div className="border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
        <h3 className="text-sm font-semibold text-slate-900">Sent Inquiries</h3>
        {messages.length > 0 ? (
          <div className="mt-3 divide-y divide-slate-100 text-sm">
            {messages.slice(0, 4).map((m) => (
              <div key={m._id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800">{m.subject}</p>
                  <p className="truncate text-xs text-slate-500">{m.message}</p>
                </div>
                <StatusBadge status={m.status} />
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">No messages sent yet.</p>
        )}
      </div>
    </div>
  );
}
