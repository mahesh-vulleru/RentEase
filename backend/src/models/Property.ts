import mongoose, { Document, Schema, Types } from 'mongoose';

export type PropertyType = 'apartment' | 'house' | 'villa' | 'studio' | 'commercial';
export type PropertyStatus = 'available' | 'rented' | 'maintenance' | 'pending_approval' | 'archived';
export const REPORT_STATUSES = ['pending', 'reviewed', 'resolved'] as const;
export const REPORT_ACTIONS = ['review', 'resolve', 'dismiss', 'hide', 'restore'] as const;
type ReportStatus = typeof REPORT_STATUSES[number];
interface PropertyReport {
  _id: Types.ObjectId;
  reporter: Types.ObjectId;
  reason: string;
  reportedAt: Date;
  status: ReportStatus;
  history: {
    actor: Types.ObjectId;
    action: typeof REPORT_ACTIONS[number];
    previousStatus: ReportStatus;
    status: ReportStatus;
    reason?: string;
    at: Date;
  }[];
}

export interface IPropertyAddress {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

export interface IPropertyLocation {
  lat?: number;
  lng?: number;
}

export interface IPropertyAvailability {
  isAvailable: boolean;
  availableFrom?: Date;
}

export interface IProperty extends Document {
  title: string;
  description: string;
  type: PropertyType;
  address: IPropertyAddress;
  location?: IPropertyLocation;
  monthlyRent: number;
  price?: number;
  securityDeposit: number;
  bedrooms: number;
  bathrooms: number;
  areaSqFt?: number;
  amenities: string[];
  images: string[];
  availability: IPropertyAvailability;
  owner: Types.ObjectId;
  agent?: Types.ObjectId;
  status: PropertyStatus;
  featured: boolean;
  reports?: PropertyReport[];
  reportHold?: { report: Types.ObjectId; status: PropertyStatus; isAvailable: boolean };
  createdAt: Date;
  updatedAt: Date;
}

export const PROPERTY_TYPES: PropertyType[] = ['apartment', 'house', 'villa', 'studio', 'commercial'];
export const PROPERTY_STATUSES: PropertyStatus[] = [
  'available',
  'rented',
  'maintenance',
  'pending_approval',
  'archived',
];

const propertySchema = new Schema<IProperty>(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true },
    description: { type: String, required: [true, 'Description is required'], trim: true },
    type: {
      type: String,
      enum: {
        values: PROPERTY_TYPES,
        message: 'Invalid property type',
      },
      required: [true, 'Property type is required'],
      default: 'apartment',
    },
    address: {
      street: { type: String, required: [true, 'Street address is required'], trim: true },
      city: { type: String, required: [true, 'City is required'], trim: true },
      state: { type: String, required: [true, 'State is required'], trim: true },
      zipCode: { type: String, required: [true, 'Zip code is required'], trim: true },
      country: { type: String, default: 'USA', trim: true },
    },
    location: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 },
    },
    monthlyRent: {
      type: Number,
      required: [true, 'Monthly rent is required'],
      min: [0, 'Monthly rent cannot be negative'],
    },
    price: {
      type: Number,
      min: [0, 'Price cannot be negative'],
    },
    securityDeposit: {
      type: Number,
      required: [true, 'Security deposit is required'],
      min: [0, 'Security deposit cannot be negative'],
    },
    bedrooms: {
      type: Number,
      required: [true, 'Bedrooms count is required'],
      min: [0, 'Bedrooms cannot be negative'],
    },
    bathrooms: {
      type: Number,
      required: [true, 'Bathrooms count is required'],
      min: [0, 'Bathrooms cannot be negative'],
    },
    areaSqFt: {
      type: Number,
      min: [0, 'Area cannot be negative'],
    },
    amenities: [{ type: String, trim: true }],
    images: [{ type: String, trim: true }],
    availability: {
      isAvailable: { type: Boolean, default: true },
      availableFrom: { type: Date },
    },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: [true, 'Owner is required'] },
    agent: { type: Schema.Types.ObjectId, ref: 'User' },
    status: {
      type: String,
      enum: {
        values: PROPERTY_STATUSES,
        message: 'Invalid listing status',
      },
      default: 'available',
    },
    featured: { type: Boolean, default: false },
    reports: {
      select: false, default: undefined,
      type: [{
        reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        reason: { type: String, trim: true, maxlength: 1000, required: true },
        reportedAt: { type: Date, default: Date.now },
        status: { type: String, enum: REPORT_STATUSES, default: 'pending' },
        history: [{
          _id: false,
          actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          action: { type: String, enum: REPORT_ACTIONS, required: true },
          previousStatus: { type: String, enum: REPORT_STATUSES, required: true },
          status: { type: String, enum: REPORT_STATUSES, required: true },
          reason: { type: String, trim: true, maxlength: 1000 },
          at: { type: Date, required: true },
        }],
      }],
    },
    reportHold: {
      select: false, default: undefined,
      type: {
        _id: false,
        report: { type: Schema.Types.ObjectId, required: true },
        status: { type: String, enum: PROPERTY_STATUSES, required: true },
        isAvailable: { type: Boolean, required: true },
      },
    },
  },
  { timestamps: true }
);

propertySchema.pre('validate', function (next) {
  if (this.monthlyRent === undefined && this.price !== undefined) {
    this.monthlyRent = this.price;
  }
  if (this.price === undefined && this.monthlyRent !== undefined) {
    this.price = this.monthlyRent;
  }
  next();
});

// Regular listing edits must not undo a moderation hold or erase report history.
propertySchema.pre('findOneAndUpdate', function () {
  this.where({ reportHold: null });
});
propertySchema.pre('findOneAndDelete', function () {
  this.where({ 'reports.0': { $exists: false } });
});

export const Property = mongoose.model<IProperty>('Property', propertySchema);
