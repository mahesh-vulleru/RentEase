export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold text-slate-900">About RentEase</h1>
      <p className="mt-4 text-base leading-relaxed text-slate-600">
        RentEase is a full-stack property rental and management platform built to unify every
        participant in the residential and commercial leasing lifecycle.
      </p>
      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-semibold text-slate-900">For Tenants &amp; Owners</h2>
          <p className="mt-2 text-sm text-slate-600">
            Transparent lease tracking, automated rent payment records, and streamlined maintenance
            workflows.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-semibold text-slate-900">For Agents &amp; Admins</h2>
          <p className="mt-2 text-sm text-slate-600">
            Dedicated operational consoles for listing management, tenant screening, and platform
            governance.
          </p>
        </div>
      </div>
    </div>
  );
}
