import { Link } from 'react-router-dom';
import { BedDouble, Bath, MapPin, Maximize } from 'lucide-react';
import { Property } from '../../types';
import { StatusBadge } from './StatusBadge';

export function PropertyCard({ property }: { property: Property }) {
  return (
    <Link
      to={`/properties/${property._id}`}
      className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
    >
      <div className="relative h-48 w-full bg-slate-200">
        {property.images?.[0] ? (
          <img
            src={property.images[0]}
            alt={property.title}
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-indigo-50 to-slate-100 text-sm text-slate-400">
            No image available
          </div>
        )}
        <div className="absolute right-3 top-3">
          <StatusBadge status={property.status} />
        </div>
      </div>

      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-slate-900 group-hover:text-indigo-600">{property.title}</h3>
          <span className="shrink-0 font-bold text-indigo-600">${property.price.toLocaleString()}/mo</span>
        </div>

        <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
          <MapPin className="h-3.5 w-3.5" />
          {property.address.city}, {property.address.state}
        </p>

        <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span className="flex items-center gap-1">
            <BedDouble className="h-3.5 w-3.5" /> {property.bedrooms} bd
          </span>
          <span className="flex items-center gap-1">
            <Bath className="h-3.5 w-3.5" /> {property.bathrooms} ba
          </span>
          <span className="flex items-center gap-1">
            <Maximize className="h-3.5 w-3.5" /> {property.areaSqFt} sqft
          </span>
        </div>
      </div>
    </Link>
  );
}
