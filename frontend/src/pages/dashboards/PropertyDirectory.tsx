import { useEffect, useState } from 'react';
import { Building2, Clock, DoorOpen, Home, ImageOff } from 'lucide-react';
import { StatCard } from '../../components/shared/StatCard';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { PropertyPreview, propertyImage, propertyRent, type Listing } from './PropertyVerification';
import { useAdminData } from './useAdminData';

type Directory = {
  properties: Listing[];
  total: number;
  totalPages: number;
  counts: { total: number; available: number; occupied: number; pending: number };
};
const control = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50';

function Thumbnail({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? (
    <img loading="lazy" src={propertyImage(src)} alt="" className="h-12 w-16 rounded-lg object-cover" onError={() => setFailed(true)} />
  ) : (
    <div className="grid h-12 w-16 place-items-center rounded-lg bg-slate-100 text-slate-400">
      <ImageOff size={18} aria-label="No image available" />
    </div>
  );
}

export function PropertyDirectory() {
  const [filters, setFilters] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Listing>();
  const { data, feedback, refresh } = useAdminData<Directory>('/admin/properties/directory?page=' + page + '&' + filters);

  useEffect(() => {
    if (data && page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages));
  }, [data, page]);

  return (
    <div className="space-y-6 text-sm text-slate-900">
      <h1 className="text-2xl font-bold">All Properties</h1>
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Total properties" value={data.counts.total} icon={<Building2 size={20} />} />
          <StatCard title="Available" value={data.counts.available} icon={<DoorOpen size={20} />} />
          <StatCard title="Occupied" value={data.counts.occupied} icon={<Home size={20} />} />
          <StatCard title="Pending verification" value={data.counts.pending} icon={<Clock size={20} />} />
        </div>
      )}
      <form className="flex flex-wrap gap-3" onSubmit={event => {
        event.preventDefault();
        const params = new URLSearchParams();
        new FormData(event.currentTarget).forEach((value, key) => {
          if (String(value).trim()) params.set(key, String(value).trim());
        });
        setPage(1);
        setFilters(params.toString());
        refresh();
      }} onReset={() => { setPage(1); setFilters(''); }}>
        <input type="search" name="search" aria-label="Search properties" maxLength={100}
          className={control + ' min-w-56 flex-1'} placeholder="Title, owner or location" />
        <select className={control} name="type" aria-label="Category">
          <option value="">All categories</option>
          {['Apartment', 'House', 'Villa', 'Studio', 'Commercial'].map(type =>
            <option key={type} value={type.toLowerCase()}>{type}</option>)}
        </select>
        <select className={control} name="availability" aria-label="Availability">
          <option value="">All availability</option>
          <option value="available">Available</option>
          <option value="occupied">Occupied</option>
          <option value="unavailable">Unavailable</option>
        </select>
        <select className={control} name="verification" aria-label="Verification status">
          <option value="">All verification statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="not_recorded">Not recorded</option>
        </select>
        <select className={control} name="sort" aria-label="Sort properties">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="rent_asc">Rent low to high</option>
          <option value="rent_desc">Rent high to low</option>
        </select>
        <button className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white">Apply filters</button>
        <button type="reset" className={control}>Reset</button>
      </form>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        {!data ? feedback : !data.properties.length ? (
          <p role="status">{data.counts.total ? 'No properties match your filters.' : 'No properties listed yet.'}</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead><tr>{['Property', 'Owner', 'Location', 'Category', 'Monthly rent', 'Status', 'Verification'].map(label =>
                  <th key={label} className="whitespace-nowrap px-3 py-2 font-medium text-slate-500">{label}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.properties.map(item => (
                    <tr key={item._id}>
                      <td className="px-3 py-4">
                        <button className="flex items-center gap-3 text-left font-medium text-indigo-700 hover:underline"
                          onClick={() => setSelected(item)} aria-label={'Preview ' + item.title}>
                          <Thumbnail key={item.images?.[0]} src={item.images?.[0]} />
                          <span className="min-w-32 break-words">{item.title}</span>
                        </button>
                      </td>
                      <td className="px-3">{item.owner?.name || 'Unavailable'}</td>
                      <td className="min-w-36 px-3">{[item.address.city, item.address.state].filter(Boolean).join(', ')}</td>
                      <td className="px-3 capitalize">{item.type}</td>
                      <td className="px-3 tabular-nums">{propertyRent(item)}</td>
                      <td className="px-3">
                        <StatusBadge status={item.status === 'rented' ? 'occupied' : item.status} />
                        {item.status === 'available' && item.availabilityLabel === 'unavailable' &&
                          <p className="mt-1 text-xs text-slate-500">Marked unavailable</p>}
                      </td>
                      <td className="px-3"><StatusBadge status={item.verification ?? 'not_recorded'} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
              {data.total} properties · Page {page} of {data.totalPages}
              <button className={control} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
              <button className={control} disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </>
        )}
      </section>
      {selected && <PropertyPreview item={selected} close={() => setSelected(undefined)} />}
    </div>
  );
}
