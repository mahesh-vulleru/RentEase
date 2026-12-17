import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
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
  const [location, setLocation] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [maxRent, setMaxRent] = useState('');
  const [properties, setProperties] = useState<Property[]>([]);
  const [totalListed, setTotalListed] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchFeatured = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ properties: Property[] }>('/properties');
      const list = res.properties || [];
      setTotalListed(list.length);
      setProperties(list.slice(0, 3));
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
    const params = new URLSearchParams();
    if (location.trim()) params.set('city', location.trim());
    if (propertyType) params.set('type', propertyType);
    if (maxRent.trim()) params.set('maxPrice', maxRent.trim());
    const qs = params.toString();
    navigate(qs ? `/properties?${qs}` : '/properties');
  };

  return (
    <div className="bg-[#FAF7F2] text-emerald-950">
      {/* 2. Hero Section */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <span className="inline-flex items-center rounded-full bg-emerald-900/10 px-3 py-1 text-xs font-semibold text-emerald-900">
              Trusted Residential &amp; Commercial Rentals
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-emerald-950 sm:text-5xl">
              Find a home you love. Rent with complete clarity.
            </h1>
            <p className="mt-4 max-w-xl text-base text-emerald-950/75 sm:text-lg">
              RentEase connects tenants, property owners, and leasing agents in one warm,
              transparent, and secure rental workspace.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/properties"
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-orange-700"
              >
                Browse Properties <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-900/20 bg-white px-6 py-3 text-sm font-semibold text-emerald-900 hover:bg-stone-50"
              >
                List Your Property
              </Link>
            </div>
          </div>

          <div className="relative">
            <img
              src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1000&q=80"
              alt="Warm sunlit living room"
              className="h-80 w-full rounded-2xl object-cover shadow-lg sm:h-96"
            />
          </div>
        </div>

        {/* 3. Property Search Bar */}
        <form
          onSubmit={handleSearch}
          className="mt-10 grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label className="block text-xs font-semibold text-emerald-900">Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="City or neighborhood..."
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-emerald-900">Property Type</label>
            <select
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            >
              <option value="">All Types</option>
              <option value="apartment">Apartment</option>
              <option value="house">House</option>
              <option value="villa">Villa</option>
              <option value="studio">Studio</option>
              <option value="commercial">Commercial</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-emerald-900">Max Monthly Rent</label>
            <input
              type="number"
              min={0}
              value={maxRent}
              onChange={(e) => setMaxRent(e.target.value)}
              placeholder="e.g. 3500"
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <Search className="h-4 w-4" /> Search Listings
            </button>
          </div>
        </form>
      </section>

      {/* 4. Platform Statistics (real API count when available) */}
      {totalListed !== null && (
        <section className="border-y border-stone-200 bg-white py-8">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-around gap-6 px-4 text-center sm:px-6 lg:px-8">
            <div>
              <p className="text-2xl font-extrabold text-emerald-900">{totalListed}</p>
              <p className="text-xs font-medium text-emerald-950/70">Active Listings Available</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-emerald-900">4</p>
              <p className="text-xs font-medium text-emerald-950/70">Role-Based Portals</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-orange-600">100%</p>
              <p className="text-xs font-medium text-emerald-950/70">Verified Agreement Workflow</p>
            </div>
          </div>
        </section>
      )}

      {/* 5. How RentEase Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-center text-2xl font-bold text-emerald-950">How RentEase Works</h2>
        <p className="mt-2 text-center text-sm text-emerald-950/70">Three simple steps to your next home.</p>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            { step: '1. Search', desc: 'Filter verified properties by location, type, and budget.', icon: Search },
            { step: '2. Schedule a Visit', desc: 'Book a tour directly with an assigned leasing agent.', icon: CalendarCheck },
            { step: '3. Rent', desc: 'Finalize your rental agreement and track payments online.', icon: KeyRound },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm">
                <div className="mx-auto inline-flex rounded-xl bg-orange-50 p-3 text-orange-600">
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-emerald-950">{item.step}</h3>
                <p className="mt-2 text-sm text-emerald-950/70">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Featured Properties */}
      <section className="bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-emerald-950">Featured Properties</h2>
              <p className="mt-1 text-sm text-emerald-950/70">Real listings from our live catalog.</p>
            </div>
            <Link to="/properties" className="text-sm font-semibold text-orange-600 hover:text-orange-700">
              View all →
            </Link>
          </div>

          {loading ? (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-72 animate-pulse rounded-2xl border border-stone-200 bg-stone-50" />
              ))}
            </div>
          ) : error ? (
            <div className="mt-8 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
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
            <div className="mt-8 rounded-2xl border border-stone-200 bg-[#FAF7F2] p-10 text-center text-sm text-emerald-950/70">
              No properties are currently listed. Check back soon!
            </div>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {properties.map((property) => (
                <PropertyCard key={property._id} property={property} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 7. Why Choose RentEase (4 benefits) */}
      <section id="why-rentease" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-center text-2xl font-bold text-emerald-950">Why Choose RentEase</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { title: 'Verified Listings', desc: 'Every property is reviewed before going live.', icon: CheckCircle2 },
            { title: 'Owner Insights', desc: 'Real-time occupancy and rental income tracking.', icon: Building2 },
            { title: 'Agent Coordination', desc: 'Streamlined leads, visits, and agreements.', icon: Users },
            { title: 'Secure Access', desc: 'Role-protected portals for every participant.', icon: ShieldCheck },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <div className="inline-flex rounded-lg bg-emerald-900 p-2.5 text-orange-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-emerald-950">{item.title}</h3>
                <p className="mt-2 text-sm text-emerald-950/70">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 8. Testimonials */}
      <section className="bg-stone-100 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-bold text-emerald-950">What Our Community Says</h2>
          <p className="mt-1 text-center text-xs text-emerald-950/60">Sample testimonials</p>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {SAMPLE_TESTIMONIALS.map((t) => (
              <div key={t.name} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <p className="text-sm italic text-emerald-950/80">&ldquo;{t.quote}&rdquo;</p>
                <div className="mt-4 border-t border-stone-100 pt-3">
                  <p className="text-sm font-semibold text-emerald-950">{t.name}</p>
                  <p className="text-xs font-medium text-orange-600">{t.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Full-width CTA Banner */}
      <section className="bg-emerald-900 py-16 text-center text-white">
        <div className="mx-auto max-w-3xl px-4">
          <h2 className="text-3xl font-bold">Ready to find or list your next property?</h2>
          <p className="mt-3 text-sm text-stone-200">
            Join RentEase today as a tenant, property owner, or leasing agent.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              to="/properties"
              className="rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white hover:bg-orange-700"
            >
              Browse Properties
            </Link>
            <Link
              to="/register"
              className="rounded-xl border border-white/30 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              Get Started
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
