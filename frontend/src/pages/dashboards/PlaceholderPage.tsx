import { Construction } from 'lucide-react';

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
      <Construction className="mx-auto h-10 w-10 text-indigo-500" />
      <h1 className="mt-3 text-xl font-bold text-slate-900">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">
        This module is scheduled for an upcoming release.
      </p>
    </div>
  );
}
