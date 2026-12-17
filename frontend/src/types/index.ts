export type UserRole = 'tenant' | 'owner' | 'agent' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  avatar?: string;
  bio?: string;
  address?: string;
  lastLoginAt?: string;
  createdAt?: string;
}

export type PropertyType = 'apartment' | 'house' | 'villa' | 'studio' | 'commercial';
export type PropertyStatus = 'available' | 'rented' | 'maintenance' | 'pending_approval' | 'archived';

export interface Property {
  _id: string;
  title: string;
  description: string;
  address: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  location?: {
    lat?: number;
    lng?: number;
  };
  monthlyRent?: number;
  price: number;
  securityDeposit?: number;
  type: PropertyType;
  bedrooms: number;
  bathrooms: number;
  areaSqFt?: number;
  status: PropertyStatus;
  amenities: string[];
  images: string[];
  availability?: {
    isAvailable: boolean;
    availableFrom?: string;
  };
  featured?: boolean;
}

export interface CreatePropertyPayload {
  title: string;
  description: string;
  type: PropertyType;
  monthlyRent: number;
  securityDeposit: number;
  bedrooms: number;
  bathrooms: number;
  areaSqFt?: number;
  address: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  location?: {
    lat?: number;
    lng?: number;
  };
  amenities: string[];
  images?: string[];
}

export interface DashboardStats {
  propertiesCount: number;
  activeLeases: number;
  pendingPayments: number;
  openMaintenance: number;
  usersCount?: number;
}
