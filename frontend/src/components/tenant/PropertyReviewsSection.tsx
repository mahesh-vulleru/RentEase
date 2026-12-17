import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface ReviewItem {
  _id: string;
  rating: number;
  comment: string;
  createdAt?: string;
  tenant?: { _id?: string; name?: string };
}

export function PropertyReviewsSection({ propertyId }: { propertyId: string }) {
  const { user, token } = useAuth();
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canReview = Boolean(token && user && (user.role === 'tenant' || user.role === 'admin'));

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ reviews: ReviewItem[]; averageRating: number }>(
        `/tenant/properties/${propertyId}/reviews`
      );
      setReviews(res.reviews ?? []);
      setAverageRating(res.averageRating ?? 0);
    } catch {
      // Ignore if backend/DB offline or sample ID
    }
  }, [propertyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (comment.trim().length < 5) {
      setError('Please write at least 5 characters for your review.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/tenant/properties/${propertyId}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment: comment.trim() }),
      });
      setComment('');
      await load();
    } catch (err) {
      setError((err as Error).message || 'Unable to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/tenant/reviews/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError((err as Error).message || 'Unable to delete review.');
    }
  };

  return (
    <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">Tenant Reviews & Ratings</h2>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
          <Star className="h-3.5 w-3.5 fill-current" />
          {averageRating > 0 ? `${averageRating} / 5 (${reviews.length})` : 'No ratings yet'}
        </div>
      </div>

      {canReview && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 border-b border-slate-100 pb-5">
          {error && <p className="text-xs text-rose-600">{error}</p>}
          <div className="flex items-center gap-2">
            <label htmlFor="review-rating" className="text-xs font-medium text-slate-600">
              Rating:
            </label>
            <select
              id="review-rating"
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-none"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} Star{n > 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share your experience with this property..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? 'Posting...' : 'Post Review'}
          </button>
        </form>
      )}

      {reviews.length > 0 ? (
        <div className="mt-4 divide-y divide-slate-100 text-sm">
          {reviews.map((rev) => (
            <div key={rev._id} className="flex items-start justify-between gap-3 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900">{rev.tenant?.name ?? 'Tenant'}</span>
                  <span className="inline-flex items-center gap-0.5 text-xs font-medium text-amber-600">
                    <Star className="h-3 w-3 fill-current" /> {rev.rating}
                  </span>
                </div>
                <p className="mt-1 text-slate-600">{rev.comment}</p>
              </div>
              {user && rev.tenant?._id === user.id && (
                <button
                  type="button"
                  aria-label="Delete review"
                  onClick={() => void handleDelete(rev._id)}
                  className="text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-500">Be the first tenant to review this property.</p>
      )}
    </div>
  );
}
