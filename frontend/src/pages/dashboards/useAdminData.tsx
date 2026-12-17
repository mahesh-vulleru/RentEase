import { useEffect, useState } from 'react';
import { apiFetch } from '../../services/api';

export function useAdminData<T>(path: string | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setData(undefined);
    setError('');
    apiFetch<T>(path, { signal: controller.signal, cache: 'no-store' })
      .then(result => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err.message || 'Unable to load data.');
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
