import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { Calendar, Camera, CheckCircle2, MessageSquare, Star, Wrench, XCircle } from 'lucide-react';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';
import { Property } from '../../types';

interface MaintenanceItem {
  _id: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  photos?: string[];
  comments?: { authorName: string; role: string; message: string; createdAt: string }[];
  createdAt: string;
  property?: { _id?: string; title?: string };
}

interface VisitItem {
  _id: string;
  visitDate: string;
  timeSlot: string;
  status: string;
  notes?: string;
  feedback?: { rating: number; comment?: string };
  property?: { _id?: string; title?: string; address?: { city?: string } };
  agent?: { name?: string };
}

const STATUS_FILTERS = ['all', 'open', 'in_progress', 'resolved', 'closed'] as const;

export function TenantMaintenancePage() {
  const { token } = useAuth();
  const [requests, setRequests] = useState<MaintenanceItem[]>([]);
  const [visits, setVisits] = useState<VisitItem[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('all');

  const [propertyId, setPropertyId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [photos, setPhotos] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlot, setRescheduleSlot] = useState('10:00 AM');
  const [feedbackId, setFeedbackId] = useState<string | null>(null);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [openChatId, setOpenChatId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = useCallback(async () => {
    if (!token) {
      setRequests([]);
      setVisits([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const query = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const [maintRes, visitsRes, propsRes] = await Promise.all([
        apiFetch<{ maintenanceRequests: MaintenanceItem[] }>(`/tenant/maintenance${query}`),
        apiFetch<{ visits: VisitItem[] }>('/tenant/visits'),
        apiFetch<{ properties: Property[] }>('/properties').catch(() => ({ properties: [] })),
      ]);
      setRequests(maintRes.maintenanceRequests ?? []);
      setVisits(visitsRes.visits ?? []);
      const list = propsRes.properties ?? [];
      setProperties(list);
      if (!propertyId && list.length > 0) {
        setPropertyId(list[0]._id);
      }
    } catch (err) {
      setError((err as Error).message || 'Unable to load maintenance and visits.');
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, propertyId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePhotoSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (photos.length + files.length > 5) {
      setError('You can attach up to 5 photos per maintenance request.');
      return;
    }
    for (const file of files) {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 450 * 1024) {
        setError('Each photo must be PNG, JPG, or WebP under 450 KB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => [...prev.slice(0, 4), reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (title.trim().length < 3) {
      setError('Title must be at least 3 characters.');
      return;
    }
    if (description.trim().length < 5) {
      setError('Description must be at least 5 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/tenant/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          ...(propertyId ? { propertyId } : {}),
          title: title.trim(),
          description: description.trim(),
          priority,
          photos,
        }),
      });
      setTitle('');
      setDescription('');
      setPhotos([]);
      setSuccess('Maintenance request submitted.');
      await loadData();
    } catch (err) {
      setError((err as Error).message || 'Unable to submit maintenance request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseRequest = async (id: string) => {
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/tenant/maintenance/${id}/close`, { method: 'PATCH' });
      setSuccess('Maintenance request marked as closed.');
      await loadData();
    } catch (err) {
      setError((err as Error).message || 'Unable to close maintenance request.');
    }
  };

  const handlePostComment = async (id: string) => {
    const text = (commentInputs[id] ?? '').trim();
    if (text.length < 2) {
      setError('Comment must be at least 2 characters.');
      return;
    }
    setError('');
    try {
      await apiFetch(`/tenant/maintenance/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ message: text }),
      });
      setCommentInputs((prev) => ({ ...prev, [id]: '' }));
      await loadData();
    } catch (err) {
      setError((err as Error).message || 'Unable to post comment.');
    }
  };

  const handleCancelVisit = async (id: string) => {
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/tenant/visits/${id}/cancel`, { method: 'PATCH' });
      setSuccess('Property visit cancelled.');
      await loadData();
    } catch (err) {
      setError((err as Error).message || 'Unable to cancel property visit.');
    }
  };

  const handleRescheduleVisit = async (id: string) => {
    setError('');
    setSuccess('');
    if (!rescheduleDate) {
      setError('Please choose a new visit date.');
      return;
    }
    try {
      await apiFetch(`/tenant/visits/${id}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({ visitDate: rescheduleDate, timeSlot: rescheduleSlot }),
      });
      setRescheduleId(null);
      setSuccess('Property visit rescheduled.');
      await loadData();
    } catch (err) {
      setError((err as Error).message || 'Unable to reschedule property visit.');
    }
  };

  const handleSubmitFeedback = async (id: string) => {
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/tenant/visits/${id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating: feedbackRating, comment: feedbackComment.trim() }),
      });
      setFeedbackId(null);
      setFeedbackComment('');
      setSuccess('Visit feedback submitted.');
      await loadData();
    } catch (err) {
      setError((err as Error).message || 'Unable to submit visit feedback.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Maintenance & Property Visits</h1>
        <p className="mt-1 text-sm text-slate-600">
          Submit repair tickets, track resolution progress, and manage scheduled property tours.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {success && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
        >
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">New Maintenance Request</h2>
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="maint-prop" className="block text-sm font-medium text-slate-700">
                Property
              </label>
              <select
                id="maint-prop"
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Use active lease property</option>
                {properties.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="maint-title" className="block text-sm font-medium text-slate-700">
                Issue Title
              </label>
              <input
                id="maint-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Water heater temperature issue"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="maint-priority" className="block text-sm font-medium text-slate-700">
                Priority
              </label>
              <select
                id="maint-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label htmlFor="maint-desc" className="block text-sm font-medium text-slate-700">
                Description
              </label>
              <textarea
                id="maint-desc"
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe where the issue is and when it started..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                <Camera className="h-3.5 w-3.5" />
                Attach Photos ({photos.length}/5)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
              {photos.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {photos.map((src, idx) => (
                    <div key={idx} className="relative h-12 w-12 overflow-hidden rounded border border-slate-200">
                      <img src={src} alt={`Attachment ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute right-0 top-0 bg-slate-900/70 px-1 text-[10px] text-white"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !token}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>

        <div className="space-y-6 lg:col-span-3">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">Your Maintenance Requests</h2>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_FILTERS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize transition ${
                      statusFilter === st
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <p className="mt-4 text-sm text-slate-500">Loading requests...</p>
            ) : requests.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No maintenance requests match this filter.</p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 text-sm">
                {requests.map((item) => (
                  <div key={item._id} className="space-y-2 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{item.title}</p>
                        <p className="text-xs text-slate-500">
                          {item.property?.title ?? 'Property'} · Priority:{' '}
                          <span className="capitalize">{item.priority}</span>
                        </p>
                        <p className="mt-1 text-xs text-slate-600">{item.description}</p>
                        {item.photos && item.photos.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {item.photos.map((src, idx) => (
                              <img
                                key={idx}
                                src={src}
                                alt={`Issue ${idx + 1}`}
                                className="h-10 w-10 rounded border border-slate-200 object-cover"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={item.status} />
                        <button
                          type="button"
                          onClick={() => setOpenChatId(openChatId === item._id ? null : item._id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          Chat ({item.comments?.length ?? 0})
                        </button>
                        {item.status !== 'closed' && (
                          <button
                            type="button"
                            onClick={() => void handleCloseRequest(item._id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Close
                          </button>
                        )}
                      </div>
                    </div>

                    {openChatId === item._id && (
                      <div className="rounded-lg bg-slate-50 p-3">
                        {item.comments && item.comments.length > 0 ? (
                          <div className="mb-2 space-y-1.5 text-xs">
                            {item.comments.map((c, idx) => (
                              <div key={idx} className="rounded bg-white px-2.5 py-1.5 shadow-sm">
                                <span className="font-semibold text-slate-800">{c.authorName}</span>{' '}
                                <span className="text-[10px] uppercase text-slate-400">({c.role})</span>:{' '}
                                <span className="text-slate-700">{c.message}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="mb-2 text-xs text-slate-500">No messages yet on this ticket.</p>
                        )}
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={commentInputs[item._id] ?? ''}
                            onChange={(e) =>
                              setCommentInputs((prev) => ({ ...prev, [item._id]: e.target.value }))
                            }
                            placeholder="Write an update or question..."
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handlePostComment(item._id)}
                            className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            Send
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">Scheduled Property Visits</h2>
            </div>

            {loading ? (
              <p className="mt-4 text-sm text-slate-500">Loading visits...</p>
            ) : visits.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No property visits scheduled yet.</p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 text-sm">
                {visits.map((visit) => (
                  <div key={visit._id} className="space-y-2 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {visit.property?.title ?? 'Property Tour'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(visit.visitDate).toLocaleDateString()} · {visit.timeSlot}
                          {visit.agent?.name ? ` · Coordinator: ${visit.agent.name}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={visit.status.toLowerCase()} />
                        {visit.feedback?.rating && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                            <Star className="h-3 w-3 fill-current" /> {visit.feedback.rating}
                          </span>
                        )}
                        {visit.status === 'Completed' && !visit.feedback?.rating && (
                          <button
                            type="button"
                            onClick={() => setFeedbackId(feedbackId === visit._id ? null : visit._id)}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                          >
                            Rate Visit
                          </button>
                        )}
                        {(visit.status === 'Pending' || visit.status === 'Confirmed') && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRescheduleId(rescheduleId === visit._id ? null : visit._id);
                                setRescheduleDate(visit.visitDate.slice(0, 10));
                                setRescheduleSlot(visit.timeSlot || '10:00 AM');
                              }}
                              className="rounded-lg border border-indigo-200 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                            >
                              Reschedule
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCancelVisit(visit._id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {rescheduleId === visit._id && (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2.5">
                        <input
                          type="date"
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <select
                          value={rescheduleSlot}
                          onChange={(e) => setRescheduleSlot(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        >
                          <option value="10:00 AM">10:00 AM</option>
                          <option value="12:00 PM">12:00 PM</option>
                          <option value="02:30 PM">02:30 PM</option>
                          <option value="04:30 PM">04:30 PM</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleRescheduleVisit(visit._id)}
                          className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          Save Time
                        </button>
                      </div>
                    )}
                    {feedbackId === visit._id && (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50/60 p-2.5">
                        <select
                          value={feedbackRating}
                          onChange={(e) => setFeedbackRating(Number(e.target.value))}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} Star{n > 1 ? 's' : ''}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={feedbackComment}
                          onChange={(e) => setFeedbackComment(e.target.value)}
                          placeholder="Optional tour feedback..."
                          className="min-w-[160px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSubmitFeedback(visit._id)}
                          className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          Submit Rating
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
