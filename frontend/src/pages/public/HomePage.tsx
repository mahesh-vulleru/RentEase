import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarCheck,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Property } from '../../types';
import { apiFetch } from '../../services/api';
import { PropertyCard } from '../../components/shared/PropertyCard';

const SAMPLE_TESTIMONIALS = [
  {
    name: 'Elena Vance (Sample)',
    role: 'Tenant',
    quote: 'Scheduling a viewing and signing my lease took less than a weekend.',
  },
  {
    name: 'Marcus Sterling (Sample)',
    role: 'Property Owner',
    quote: 'I can track occupancy and verified rent payments across all my units in one place.',
  },
  {
    name: 'Priya Nair (Sample)',
    role: 'Leasing Agent',
    quote: 'Managing client leads, property visits, and agreements has never been smoother.',
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchFeatured = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ properties: Property[] }>('/properties');
      setProperties((res.properties || []).slice(0, 3));
    } catch (err) {
      setError((err as Error).message || 'Unable to load featured properties');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFeatured();
  }, [fetchFeatured]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/properties?city=${encodeURIComponent(q)}` : '/properties');
  };

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-slate-900 py-20 text-white lg:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <span className="inline-flex items-center rounded-full bg-teal-500/15 px-3 py-1 text-xs font-semibold text-teal-300">
              Smart Property Rental Platform
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-5xl">
              Find your next home. Manage every lease with ease.
            </h1>
            <p className="mt-4 max-w-xl text-base text-slate-300 sm:text-lg">
              RentEase brings tenants, property owners, and leasing agents together on one
              transparent, secure platform.
            </p>

            <form onSubmit={handleSearch} className="mt-8 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by city or neighborhood..."
                  aria-label="Search properties by city"
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-400 focus:border-teal-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-teal-400"
              >
                Search <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-6 flex flex-wrap gap-4">
              <Link
                to="/properties"
                className="text-sm font-semibold text-teal-300 hover:text-teal-200"
              >
                Browse all listings →
              </Link>
              <Link
                to="/register"
                className="text-sm font-semibold text-slate-300 hover:text-white"
              >
                List a property →
              </Link>
            </div>
          </div>

          <div className="relative hidden lg:block">
            <img
              src="https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80"
              alt="Modern residential property"
              className="h-96 w-full rounded-2xl object-cover shadow-2xl ring-1 ring-white/10"
            />
          </div>
        </div>
      </section>

      {/* Featured Properties */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Featured Properties</h2>
            <p className="mt-1 text-sm text-slate-600">Verified listings available right now.</p>
          </div>
          <Link to="/properties" className="text-sm font-semibold text-teal-600 hover:text-teal-700">
            View all →
          </Link>
        </div>

        {loading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ))}
          </div>
        ) : error ? (
          <div className="mt-8 rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-5 w-5" />
              <span>Unable to load featured properties</span>
            </div>
            <p className="mt-1 text-sm text-rose-700">{error}</p>
            <button
              onClick={fetchFeatured}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        ) : properties.length === 0 ? (
          <div className="mt-8 rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No properties are currently listed. Check back soon!
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {properties.map((property) => (
              <PropertyCard key={property._id} property={property} />
            ))}
          </div>
        )}
      </section>

      {/* How It Works */}
      <section className="bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-bold text-slate-900">How It Works</h2>
          <p className="mt-2 text-center text-sm text-slate-600">Three simple steps to your next rental.</p>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {[
              { step: '1. Search', desc: 'Filter verified homes by city, price, and amenities.', icon: Search },
              { step: '2. Schedule a Visit', desc: 'Book a tour directly with an assigned leasing agent.', icon: CalendarCheck },
              { step: '3. Rent', desc: 'Sign your agreement and manage rent payments online.', icon: KeyRound },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
                  <div className="mx-auto inline-flex rounded-xl bg-teal-50 p-3 text-teal-600">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900">{item.step}</h3>
                  <p className="mt-2 text-sm text-slate-600">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Why RentEase */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-center text-2xl font-bold text-slate-900">Why RentEase</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            { title: 'For Tenants', desc: 'Transparent listings, instant visit scheduling, and digital receipts.', icon: KeyRound },
            { title: 'For Owners', desc: 'Real-time occupancy tracking and verified rental income summaries.', icon: Building2 },
            { title: 'For Agents', desc: 'Unified pipeline for assigned properties, leads, and agreements.', icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="inline-flex rounded-lg bg-slate-900 p-2.5 text-teal-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Testimonials (Sample) */}
      <section className="bg-slate-100 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-bold text-slate-900">What Our Users Say</h2>
          <p className="mt-1 text-center text-xs text-slate-500">Sample testimonials</p>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {SAMPLE_TESTIMONIALS.map((t) => (
              <div key={t.name} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-sm italic text-slate-600">&ldquo;{t.quote}&rdquo;</p>
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-sm font-semibold text-slate-900">{t.name}</p>
                  <p className="text-xs text-teal-600">{t.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-slate-900 py-16 text-center text-white">
        <div className="mx-auto max-w-3xl px-4">
          <ShieldCheck className="mx-auto h-10 w-10 text-teal-400" />
          <h2 className="mt-4 text-3xl font-bold">Ready to get started with RentEase?</h2>
          <p className="mt-3 text-sm text-slate-300">
            Browse verified rentals or create an account to list and manage your properties.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              to="/properties"
              className="rounded-lg bg-teal-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-teal-400"
            >
              Find a Property
            </Link>
            <Link
              to="/register"
              className="rounded-lg border border-slate-700 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800"
            >
              List Your Property
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
