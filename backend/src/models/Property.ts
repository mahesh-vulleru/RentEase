import mongoose, { Document, Schema, Types } from 'mongoose';

export type PropertyType = 'apartment' | 'house' | 'villa' | 'studio' | 'commercial';
export type PropertyStatus = 'available' | 'rented' | 'maintenance' | 'pending_approval' | 'rejected';

export interface IProperty extends Document {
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
  type: PropertyType;
  bedrooms: number;
  bathrooms: number;
  areaSqFt: number;
  status: PropertyStatus;
  decision?: 'approved' | 'rejected';
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  rejectionReason?: string;
  amenities: string[];
  images: string[];
  owner: Types.ObjectId;
  agent?: Types.ObjectId;
  featured: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const propertySchema = new Schema<IProperty>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    address: {
      street: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      zipCode: { type: String, required: true },
      country: { type: String, default: 'USA' },
    },
    price: { type: Number, required: true, min: 0 },
    type: {
      type: String,
      enum: ['apartment', 'house', 'villa', 'studio', 'commercial'],
      default: 'apartment',
    },
    bedrooms: { type: Number, required: true, min: 0 },
    bathrooms: { type: Number, required: true, min: 0 },
    areaSqFt: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['available', 'rented', 'maintenance', 'pending_approval', 'rejected'],
      default: 'available',
    },
    decision: { type: String, enum: ['approved', 'rejected'], select: false },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', select: false },
    reviewedAt: { type: Date, select: false },
    rejectionReason: { type: String, trim: true, maxlength: 1000, select: false },
    amenities: [{ type: String }],
    images: [{ type: String }],
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    agent: { type: Schema.Types.ObjectId, ref: 'User' },
    featured: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Property = mongoose.model<IProperty>('Property', propertySchema);
