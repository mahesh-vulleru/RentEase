import type { PropertyType } from '../types';

export interface PropertyFormValues {
  title: string;
  description: string;
  type: PropertyType;
  monthlyRent: string;
  securityDeposit: string;
  bedrooms: string;
  bathrooms: string;
  areaSqFt: string;
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  lat: string;
  lng: string;
  amenities: string[];
}

export type PropertyFormErrors = Partial<Record<keyof PropertyFormValues, string>>;

export const INITIAL_PROPERTY_FORM_VALUES: PropertyFormValues = {
  title: '',
  description: '',
  type: 'apartment',
  monthlyRent: '',
  securityDeposit: '',
  bedrooms: '1',
  bathrooms: '1',
  areaSqFt: '',
  street: '',
  city: '',
  state: '',
  zipCode: '',
  country: 'USA',
  lat: '',
  lng: '',
  amenities: [],
};

export function validatePropertyForm(values: PropertyFormValues): PropertyFormErrors {
  const errors: PropertyFormErrors = {};

  if (!values.title.trim()) errors.title = 'Property title is required';
  if (!values.description.trim()) errors.description = 'Description is required';
  if (!values.street.trim()) errors.street = 'Street address is required';
  if (!values.city.trim()) errors.city = 'City is required';
  if (!values.state.trim()) errors.state = 'State is required';
  if (!values.zipCode.trim()) errors.zipCode = 'Zip code is required';

  const rent = Number(values.monthlyRent);
  if (values.monthlyRent.trim() === '' || Number.isNaN(rent) || rent < 0) {
    errors.monthlyRent = 'Monthly rent must be a non-negative number';
  }

  const deposit = Number(values.securityDeposit);
  if (values.securityDeposit.trim() === '' || Number.isNaN(deposit) || deposit < 0) {
    errors.securityDeposit = 'Security deposit must be a non-negative number';
  }

  const beds = Number(values.bedrooms);
  if (values.bedrooms.trim() === '' || Number.isNaN(beds) || beds < 0) {
    errors.bedrooms = 'Bedrooms must be 0 or more';
  }

  const baths = Number(values.bathrooms);
  if (values.bathrooms.trim() === '' || Number.isNaN(baths) || baths < 0) {
    errors.bathrooms = 'Bathrooms must be 0 or more';
  }

  if (values.areaSqFt.trim() !== '') {
    const area = Number(values.areaSqFt);
    if (Number.isNaN(area) || area < 0) {
      errors.areaSqFt = 'Area must be a non-negative number';
    }
  }

  if (values.lat.trim() !== '') {
    const lat = Number(values.lat);
    if (Number.isNaN(lat) || lat < -90 || lat > 90) {
      errors.lat = 'Latitude must be between -90 and 90';
    }
  }

  if (values.lng.trim() !== '') {
    const lng = Number(values.lng);
    if (Number.isNaN(lng) || lng < -180 || lng > 180) {
      errors.lng = 'Longitude must be between -180 and 180';
    }
  }

  return errors;
}
