import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, RotateCcw, Star, X } from 'lucide-react';
import { createProperty } from '../../services/api';
import type { Property, PropertyType } from '../../types';
import { PropertyImageUpload } from './PropertyImageUpload';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE_BYTES } from '../../utils/imageUploadValidation';
import {
  INITIAL_PROPERTY_FORM_VALUES,
  PropertyFormErrors,
  PropertyFormValues,
  validatePropertyForm,
} from '../../utils/propertyFormValidation';

const PROPERTY_TYPES: { value: PropertyType; label: string }[] = [
  { value: 'apartment', label: 'Apartment' },
  { value: 'house', label: 'House' },
  { value: 'villa', label: 'Villa' },
  { value: 'studio', label: 'Studio' },
  { value: 'commercial', label: 'Commercial' },
];

const AMENITY_OPTIONS = [
  'Parking',
  'Pool',
  'Gym',
  'Laundry',
  'Pet Friendly',
  'Air Conditioning',
  'Balcony',
  'Wi-Fi',
];

interface OwnerPropertyFormProps {
  onSuccess?: (property: Property) => void;
}

export function OwnerPropertyForm({ onSuccess }: OwnerPropertyFormProps) {
  const [values, setValues] = useState<PropertyFormValues>(INITIAL_PROPERTY_FORM_VALUES);
  const [images, setImages] = useState<string[]>([]);
  const [previews, setPreviews] = useState<{ key: string; url: string }[]>([]);
  const [coverKey, setCoverKey] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewInputRef = useRef<HTMLInputElement>(null);
  const previewsRef = useRef(previews);
  previewsRef.current = previews;
  const [errors, setErrors] = useState<PropertyFormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      previewsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, []);

  const handlePreviewChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const errors: string[] = [];
    const nextItems: { key: string; url: string }[] = [];
    const maxPreviewImages = 5;

    for (const file of files) {
      if (previews.length + nextItems.length >= maxPreviewImages) {
        errors.push(`Maximum of ${maxPreviewImages} images allowed.`);
        break;
      }
      if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
        errors.push(`${file.name}: unsupported format (JPEG, JPG, PNG, WEBP only).`);
        continue;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        errors.push(`${file.name}: exceeds 5 MB size limit.`);
        continue;
      }

      const key = `${file.name}-${file.size}-${file.lastModified}`;
      const isDuplicate =
        previews.some((item) => item.key === key) || nextItems.some((item) => item.key === key);
      if (isDuplicate) {
        continue;
      }

      nextItems.push({ key, url: URL.createObjectURL(file) });
    }

    setPreviewError(errors.length > 0 ? errors.join(' ') : null);
    if (nextItems.length > 0) {
      setPreviews((prev) => [...prev, ...nextItems]);
      if (!coverKey) {
        setCoverKey(nextItems[0].key);
      }
    }
    e.target.value = '';
  };

  const handleRemovePreview = (key: string) => {
    setPreviews((prev) => {
      const target = prev.find((item) => item.key === key);
      if (target) URL.revokeObjectURL(target.url);
      const remaining = prev.filter((item) => item.key !== key);
      if (coverKey === key) {
        setCoverKey(remaining[0]?.key ?? null);
      }
      return remaining;
    });
  };

  const handleChange = (field: keyof PropertyFormValues, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (submitError) setSubmitError(null);
    if (successMessage) setSuccessMessage(null);
  };

  const toggleAmenity = (amenity: string) => {
    setValues((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter((item) => item !== amenity)
        : [...prev.amenities, amenity],
    }));
  };

  const handleReset = () => {
    setValues(INITIAL_PROPERTY_FORM_VALUES);
    setImages([]);
    setErrors({});
    setSubmitError(null);
    setSuccessMessage(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSuccessMessage(null);

    const validationErrors = validatePropertyForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const location =
        values.lat.trim() !== '' || values.lng.trim() !== ''
          ? {
              ...(values.lat.trim() !== '' ? { lat: Number(values.lat) } : {}),
              ...(values.lng.trim() !== '' ? { lng: Number(values.lng) } : {}),
            }
          : undefined;

      const { property } = await createProperty({
        title: values.title.trim(),
        description: values.description.trim(),
        type: values.type,
        monthlyRent: Number(values.monthlyRent),
        securityDeposit: Number(values.securityDeposit),
        bedrooms: Number(values.bedrooms),
        bathrooms: Number(values.bathrooms),
        ...(values.areaSqFt.trim() !== '' ? { areaSqFt: Number(values.areaSqFt) } : {}),
        address: {
          street: values.street.trim(),
          city: values.city.trim(),
          state: values.state.trim(),
          zipCode: values.zipCode.trim(),
          country: values.country.trim() || 'USA',
        },
        ...(location ? { location } : {}),
        amenities: values.amenities,
        ...(images.length > 0 ? { images } : {}),
      });

      setValues(INITIAL_PROPERTY_FORM_VALUES);
      setImages([]);
      setErrors({});
      setSuccessMessage(`Property "${property.title}" listed successfully.`);
      onSuccess?.(property);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create property');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500';

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">List a New Property</h2>
          <p className="mt-0.5 text-sm text-slate-600">Fill in the details below to publish a rental listing.</p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          disabled={isSubmitting}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RotateCcw className="h-4 w-4" />
          Reset
        </button>
      </div>

      {submitError && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {submitError}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="property-title" className="block text-sm font-medium text-slate-700">
            Property Title *
          </label>
          <input
            id="property-title"
            type="text"
            value={values.title}
            onChange={(e) => handleChange('title', e.target.value)}
            placeholder="e.g. Sunny 2BR Apartment in Downtown"
            className={inputClass}
          />
          {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title}</p>}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="property-description" className="block text-sm font-medium text-slate-700">
            Description *
          </label>
          <textarea
            id="property-description"
            rows={3}
            value={values.description}
            onChange={(e) => handleChange('description', e.target.value)}
            placeholder="Describe the property, neighborhood, and highlights..."
            className={inputClass}
          />
          {errors.description && <p className="mt-1 text-xs text-red-600">{errors.description}</p>}
        </div>

        <div>
          <label htmlFor="property-type" className="block text-sm font-medium text-slate-700">
            Property Type *
          </label>
          <select
            id="property-type"
            value={values.type}
            onChange={(e) => handleChange('type', e.target.value)}
            className={inputClass}
          >
            {PROPERTY_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="property-area" className="block text-sm font-medium text-slate-700">
            Area (sq ft)
          </label>
          <input
            id="property-area"
            type="number"
            min="0"
            value={values.areaSqFt}
            onChange={(e) => handleChange('areaSqFt', e.target.value)}
            placeholder="e.g. 1100"
            className={inputClass}
          />
          {errors.areaSqFt && <p className="mt-1 text-xs text-red-600">{errors.areaSqFt}</p>}
        </div>

        <div>
          <label htmlFor="property-rent" className="block text-sm font-medium text-slate-700">
            Monthly Rent ($) *
          </label>
          <input
            id="property-rent"
            type="number"
            min="0"
            value={values.monthlyRent}
            onChange={(e) => handleChange('monthlyRent', e.target.value)}
            placeholder="e.g. 2400"
            className={inputClass}
          />
          {errors.monthlyRent && <p className="mt-1 text-xs text-red-600">{errors.monthlyRent}</p>}
        </div>

        <div>
          <label htmlFor="property-deposit" className="block text-sm font-medium text-slate-700">
            Security Deposit ($) *
          </label>
          <input
            id="property-deposit"
            type="number"
            min="0"
            value={values.securityDeposit}
            onChange={(e) => handleChange('securityDeposit', e.target.value)}
            placeholder="e.g. 2400"
            className={inputClass}
          />
          {errors.securityDeposit && <p className="mt-1 text-xs text-red-600">{errors.securityDeposit}</p>}
        </div>

        <div>
          <label htmlFor="property-bedrooms" className="block text-sm font-medium text-slate-700">
            Bedrooms *
          </label>
          <input
            id="property-bedrooms"
            type="number"
            min="0"
            value={values.bedrooms}
            onChange={(e) => handleChange('bedrooms', e.target.value)}
            className={inputClass}
          />
          {errors.bedrooms && <p className="mt-1 text-xs text-red-600">{errors.bedrooms}</p>}
        </div>

        <div>
          <label htmlFor="property-bathrooms" className="block text-sm font-medium text-slate-700">
            Bathrooms *
          </label>
          <input
            id="property-bathrooms"
            type="number"
            min="0"
            step="0.5"
            value={values.bathrooms}
            onChange={(e) => handleChange('bathrooms', e.target.value)}
            className={inputClass}
          />
          {errors.bathrooms && <p className="mt-1 text-xs text-red-600">{errors.bathrooms}</p>}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="property-street" className="block text-sm font-medium text-slate-700">
            Street Address *
          </label>
          <input
            id="property-street"
            type="text"
            value={values.street}
            onChange={(e) => handleChange('street', e.target.value)}
            placeholder="123 Main St"
            className={inputClass}
          />
          {errors.street && <p className="mt-1 text-xs text-red-600">{errors.street}</p>}
        </div>

        <div>
          <label htmlFor="property-city" className="block text-sm font-medium text-slate-700">
            City *
          </label>
          <input
            id="property-city"
            type="text"
            value={values.city}
            onChange={(e) => handleChange('city', e.target.value)}
            placeholder="Austin"
            className={inputClass}
          />
          {errors.city && <p className="mt-1 text-xs text-red-600">{errors.city}</p>}
        </div>

        <div>
          <label htmlFor="property-state" className="block text-sm font-medium text-slate-700">
            State *
          </label>
          <input
            id="property-state"
            type="text"
            value={values.state}
            onChange={(e) => handleChange('state', e.target.value)}
            placeholder="TX"
            className={inputClass}
          />
          {errors.state && <p className="mt-1 text-xs text-red-600">{errors.state}</p>}
        </div>

        <div>
          <label htmlFor="property-zip" className="block text-sm font-medium text-slate-700">
            Zip Code *
          </label>
          <input
            id="property-zip"
            type="text"
            value={values.zipCode}
            onChange={(e) => handleChange('zipCode', e.target.value)}
            placeholder="78701"
            className={inputClass}
          />
          {errors.zipCode && <p className="mt-1 text-xs text-red-600">{errors.zipCode}</p>}
        </div>

        <div>
          <label htmlFor="property-country" className="block text-sm font-medium text-slate-700">
            Country
          </label>
          <input
            id="property-country"
            type="text"
            value={values.country}
            onChange={(e) => handleChange('country', e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="property-lat" className="block text-sm font-medium text-slate-700">
            Latitude (optional)
          </label>
          <input
            id="property-lat"
            type="number"
            step="any"
            value={values.lat}
            onChange={(e) => handleChange('lat', e.target.value)}
            placeholder="30.2672"
            className={inputClass}
          />
          {errors.lat && <p className="mt-1 text-xs text-red-600">{errors.lat}</p>}
        </div>

        <div>
          <label htmlFor="property-lng" className="block text-sm font-medium text-slate-700">
            Longitude (optional)
          </label>
          <input
            id="property-lng"
            type="number"
            step="any"
            value={values.lng}
            onChange={(e) => handleChange('lng', e.target.value)}
            placeholder="-97.7431"
            className={inputClass}
          />
          {errors.lng && <p className="mt-1 text-xs text-red-600">{errors.lng}</p>}
        </div>

        <div className="sm:col-span-2">
          <span className="block text-sm font-medium text-slate-700">Amenities</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {AMENITY_OPTIONS.map((amenity) => {
              const selected = values.amenities.includes(amenity);
              return (
                <button
                  key={amenity}
                  type="button"
                  onClick={() => toggleAmenity(amenity)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {amenity}
                </button>
              );
            })}
          </div>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="property-image-preview" className="block text-sm font-medium text-slate-700">
            Quick Image Preview
          </label>
          <input
            ref={previewInputRef}
            id="property-image-preview"
            type="file"
            multiple
            disabled={previews.length >= 5}
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePreviewChange}
            className="mt-1 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          />
          {previews.length >= 5 && !previewError && (
            <p className="mt-1 text-xs text-amber-600">Maximum of 5 images reached.</p>
          )}
          {previewError && (
            <p role="alert" className="mt-1 text-xs text-red-600">
              {previewError}
            </p>
          )}
          {previews.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {previews.map((item, index) => {
                const isCover = item.key === coverKey;
                return (
                  <div
                    key={item.key}
                    className={`relative overflow-hidden rounded-lg border ${
                      isCover ? 'border-indigo-500 ring-1 ring-indigo-500' : 'border-slate-200'
                    }`}
                  >
                    <img
                      src={item.url}
                      alt={`Selected property preview ${index + 1}`}
                      className="h-28 w-full object-cover"
                    />
                    {isCover && (
                      <span className="absolute left-1.5 top-1.5 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Cover
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemovePreview(item.key)}
                      aria-label={`Remove selected image ${index + 1}`}
                      className="absolute right-1.5 top-1.5 rounded-lg border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-50 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    {!isCover && (
                      <button
                        type="button"
                        onClick={() => setCoverKey(item.key)}
                        className="flex w-full items-center justify-center gap-1 border-t border-slate-200 bg-white py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Star className="h-3 w-3 text-amber-500" />
                        Set as Cover
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="sm:col-span-2">
          <PropertyImageUpload images={images} onChange={setImages} />
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-3">
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {isSubmitting ? 'Submitting...' : 'Create Property'}
        </button>
      </div>
    </form>
  );
}
