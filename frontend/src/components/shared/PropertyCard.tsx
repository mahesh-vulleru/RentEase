import { Link } from 'react-router-dom';
import { BedDouble, Bath, Heart, MapPin, Maximize, Scale } from 'lucide-react';
import { Property } from '../../types';
import { StatusBadge } from './StatusBadge';

interface PropertyCardProps {
  property: Property;
  isSaved?: boolean;
  onToggleSave?: (propertyId: string) => void;
  isCompared?: boolean;
  onToggleCompare?: (property: Property) => void;
}

export function PropertyCard({
  property,
  isSaved = false,
  onToggleSave,
  isCompared = false,
  onToggleCompare,
}: PropertyCardProps) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
      {(onToggleSave || onToggleCompare) && (
        <div className="absolute left-3 top-3 z-10 flex items-center gap-1.5">
          {onToggleSave && (
            <button
              type="button"
              aria-label={isSaved ? 'Remove from saved properties' : 'Save property'}
              onClick={() => onToggleSave(property._id)}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-sm transition ${
                isSaved
                  ? 'border-rose-200 bg-rose-50 text-rose-600'
                  : 'border-slate-200 bg-white/90 text-slate-600 hover:text-rose-600'
              }`}
            >
              <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          )}
          {onToggleCompare && (
            <button
              type="button"
              aria-label={isCompared ? 'Remove from comparison' : 'Compare property'}
              onClick={() => onToggleCompare(property)}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-sm transition ${
                isCompared
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-600'
                  : 'border-slate-200 bg-white/90 text-slate-600 hover:text-indigo-600'
              }`}
            >
              <Scale className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      <Link to={`/properties/${property._id}`} className="block">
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
    </div>
  );
}
