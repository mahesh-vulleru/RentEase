import { Link } from 'react-router-dom';
import { ArrowRight, Building2, KeyRound, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function HomePage() {
  const { demoLoginAs } = useAuth();

  return (
    <div>
      <section className="bg-gradient-to-b from-indigo-50/70 to-white py-20">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
            Unified Rental Management Platform
          </span>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Renting, leasing, and property ops — simplified.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600">
            RentEase connects tenants, property owners, leasing agents, and platform administrators in one
            streamlined workspace.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              to="/properties"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              Browse Properties <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Create Account
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-center text-2xl font-bold text-slate-900">Role-Based Portals</h2>
        <p className="mt-2 text-center text-sm text-slate-600">
          Preview any dashboard immediately or sign in with your account.
        </p>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              role: 'tenant' as const,
              title: 'Tenant Portal',
              desc: 'View active leases, pay rent, and submit maintenance requests.',
              icon: KeyRound,
            },
            {
              role: 'owner' as const,
              title: 'Owner Portal',
              desc: 'Track portfolio occupancy, rental income, and property listings.',
              icon: Building2,
            },
            {
              role: 'agent' as const,
              title: 'Agent Desk',
              desc: 'Manage assigned listings, client inquiries, and viewings.',
              icon: Users,
            },
            {
              role: 'admin' as const,
              title: 'Admin Console',
              desc: 'Oversee users, approvals, compliance, and platform health.',
              icon: ShieldCheck,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.role} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div>
                  <div className="inline-flex rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-600">{item.desc}</p>
                </div>
                <Link
                  to={`/dashboard/${item.role}`}
                  onClick={() => demoLoginAs(item.role)}
                  className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Open {item.title} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
