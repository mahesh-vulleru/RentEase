import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { apiFetch } from '../../services/api';

type Status = 'healthy' | 'degraded' | 'unavailable';
type Report = {
  status: Status;
  api: Status;
  mongodb?: Status;
  uptimeSeconds?: number;
  responseMs?: number;
  checkedAt: string;
  alerts: string[];
};

function uptime(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  return [days && days + 'd', hours && hours + 'h', minutes && minutes + 'm', seconds % 60 + 's']
    .filter(Boolean).join(' ');
}

async function checkHealth(signal: AbortSignal): Promise<Report> {
  async function probe<T>(path: string) {
    const start = performance.now();
    const data = await apiFetch<T>(path, {
      cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    });
    return { data, responseMs: Math.round(performance.now() - start) };
  }

  let report: Report;
  try {
    const { data, responseMs } = await probe<Report>('/dashboard/admin/health');
    report = { ...data, responseMs };
  } catch {
    signal.throwIfAborted();
    // Admin authentication needs MongoDB. Check Express separately if it fails.
    try {
      const { data, responseMs } = await probe<{ status: string }>('/health');
      if (data.status !== 'ok') throw new Error('Health probe failed');
      report = {
        api: 'healthy', status: 'degraded', responseMs, checkedAt: new Date().toISOString(),
        alerts: ['API reachable. Admin health details could not be verified. Check your session and retry.'],
      };
    } catch {
      return {
        api: 'unavailable', status: 'unavailable', checkedAt: new Date().toISOString(),
        alerts: ['Neither health check succeeded. Check your connection and retry.'],
      };
    }
  }
  if (report.responseMs !== undefined && report.responseMs >= 1000) {
    report.status = 'degraded';
    report.api = 'degraded';
    report.alerts.push('The API health request took at least one second.');
  }
  return report;
}

export function SystemHealth() {
  const [report, setReport] = useState<Report>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal).then(result => {
      if (!controller.signal.aborted) setReport(result);
    }).catch(() => {
      if (!controller.signal.aborted) setReport({
        status: 'unavailable', api: 'unavailable', checkedAt: new Date().toISOString(),
        alerts: ['Unable to complete the health check. Please retry.'],
      });
    });
    return () => controller.abort();
  }, [attempt]);

  return (
    <section aria-labelledby="health-title" className="rounded-xl border border-slate-200 bg-white p-6 text-sm shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="health-title" className="text-base font-semibold text-slate-900">System Health</h2>
        {report && <StatusBadge status={report.status} />}
        <button disabled={!report} onClick={() => { setReport(undefined); setAttempt(n => n + 1); }}
          className="ml-auto flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-slate-700 disabled:opacity-50">
          <RefreshCw aria-hidden className="h-4 w-4" /> Refresh
        </button>
      </div>
      {!report ? <p role="status" className="mt-4 text-slate-500">Checking system health...</p> : (
        <>
          <p className="mt-1 text-xs text-slate-500">Last checked{' '}
            <time dateTime={report.checkedAt}>{new Date(report.checkedAt).toLocaleString()}</time>
          </p>
          <dl className="my-5 grid gap-4 text-slate-900 sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="mb-1 text-slate-500">Backend API</dt><dd><StatusBadge status={report.api} /></dd></div>
            <div><dt className="mb-1 text-slate-500">MongoDB</dt><dd>{report.mongodb ? <StatusBadge status={report.mongodb} /> : 'Unknown'}</dd></div>
            <div><dt className="mb-1 text-slate-500">Server uptime</dt><dd>{report.uptimeSeconds === undefined ? 'Unknown' : uptime(report.uptimeSeconds)}</dd></div>
            <div><dt className="mb-1 text-slate-500">API response time</dt><dd>{report.responseMs === undefined ? 'Unknown' : report.responseMs + ' ms'}</dd></div>
          </dl>
          <div className="border-t border-slate-100 pt-4">
            <h3 className="font-medium text-slate-900">System Alerts</h3>
            {report.alerts.length ? (
              <ul role="alert" className="mt-2 list-inside list-disc text-amber-800">
                {report.alerts.map(alert => <li key={alert}>{alert}</li>)}
              </ul>
            ) : <p role="status" className="mt-1 text-slate-500">No active alerts.</p>}
          </div>
        </>
      )}
    </section>
  );
}
