export type UserRole = 'tenant' | 'owner' | 'agent' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
}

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
  price: number;
  type: 'apartment' | 'house' | 'villa' | 'studio' | 'commercial';
  bedrooms: number;
  bathrooms: number;
  areaSqFt: number;
  status: 'available' | 'rented' | 'maintenance' | 'pending_approval';
  amenities: string[];
  images: string[];
  featured?: boolean;
}

export interface DashboardStats {
  propertiesCount: number;
  activeLeases: number;
  pendingPayments: number;
  openMaintenance: number;
  usersCount?: number;
}
