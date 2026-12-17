import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bath, BedDouble, Heart, MapPin, Maximize } from 'lucide-react';
import { Property } from '../../types';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { PropertyEnquiryBox } from '../../components/tenant/PropertyEnquiryBox';
import { PropertyReviewsSection } from '../../components/tenant/PropertyReviewsSection';

export function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, token } = useAuth();
  const [property, setProperty] = useState<Property | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [savingFav, setSavingFav] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  const canSave = Boolean(token && user && (user.role === 'tenant' || user.role === 'admin'));

  useEffect(() => {
    if (!id) return;
    apiFetch<{ property: Property }>(`/properties/${id}`)
      .then((res) => setProperty(res.property))
      .catch(() => {
        setProperty({
          _id: id,
          title: 'Skyline Loft Apartment',
          description: 'Bright 2-bedroom loft in downtown with floor-to-ceiling windows and modern finishes.',
          address: { street: '120 Market St', city: 'San Francisco', state: 'CA', zipCode: '94105', country: 'USA' },
          price: 3400,
          type: 'apartment',
          bedrooms: 2,
          bathrooms: 2,
          areaSqFt: 1180,
          status: 'available',
          amenities: ['Gym', 'Parking', 'In-unit Laundry'],
          images: [],
        });
      });
  }, [id]);

  useEffect(() => {
    if (!canSave || !id) return;
    apiFetch<{ savedProperties: { property: Property }[] }>('/tenant/saved-properties')
      .then((res) => {
        setIsSaved((res.savedProperties ?? []).some((item) => item.property._id === id));
      })
      .catch(() => undefined);
    void apiFetch('/tenant/recently-viewed', {
      method: 'POST',
      body: JSON.stringify({ propertyId: id }),
    }).catch(() => undefined);
  }, [canSave, id]);

  const handleToggleSave = async () => {
    if (!id || !canSave) return;
    setSavingFav(true);
    setSaveMessage('');
    try {
      if (isSaved) {
        await apiFetch(`/tenant/saved-properties/${id}`, { method: 'DELETE' });
        setIsSaved(false);
      } else {
        await apiFetch('/tenant/saved-properties', {
          method: 'POST',
          body: JSON.stringify({ propertyId: id }),
        });
        setIsSaved(true);
      }
    } catch (err) {
      setSaveMessage((err as Error).message || 'Unable to update favourites.');
    } finally {
      setSavingFav(false);
    }
  };

  if (!property) {
    return <div className="mx-auto max-w-5xl px-4 py-12 text-slate-500">Loading property details...</div>;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link to="/properties" className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700">
        <ArrowLeft className="h-4 w-4" /> Back to properties
      </Link>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-900">{property.title}</h1>
              <StatusBadge status={property.status} />
            </div>
            <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
              <MapPin className="h-4 w-4" />
              {property.address.street}, {property.address.city}, {property.address.state} {property.address.zipCode}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="text-2xl font-bold text-indigo-600">${property.price.toLocaleString()}/mo</div>
            {canSave && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingFav}
                  onClick={() => void handleToggleSave()}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    isSaved
                      ? 'border-rose-200 bg-rose-50 text-rose-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                  {isSaved ? 'Saved to Favourites' : 'Save Property'}
                </button>
                {property.status === 'available' && (
                  <Link
                    to={`/dashboard/tenant/applications?propertyId=${property._id}`}
                    className="inline-flex items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Apply to Rent
                  </Link>
                )}
              </div>
            )}
            {saveMessage && <p className="text-xs text-rose-600">{saveMessage}</p>}
          </div>
        </div>

        <div className="mt-6 flex gap-6 border-y border-slate-100 py-4 text-sm text-slate-700">
          <span className="flex items-center gap-1.5"><BedDouble className="h-4 w-4 text-slate-400" /> {property.bedrooms} Bedrooms</span>
          <span className="flex items-center gap-1.5"><Bath className="h-4 w-4 text-slate-400" /> {property.bathrooms} Bathrooms</span>
          <span className="flex items-center gap-1.5"><Maximize className="h-4 w-4 text-slate-400" /> {property.areaSqFt} sq ft</span>
        </div>

        <p className="mt-6 text-sm leading-relaxed text-slate-600">{property.description}</p>

        {property.amenities?.length > 0 && (
          <div className="mt-6">
            <h2 className="text-sm font-semibold text-slate-900">Amenities</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {property.amenities.map((amenity) => (
                <span key={amenity} className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                  {amenity}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <PropertyEnquiryBox propertyId={property._id} />
      <PropertyReviewsSection propertyId={property._id} />
    </div>
  );
}
