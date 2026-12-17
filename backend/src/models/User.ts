import mongoose, { Document, Schema } from 'mongoose';
import bcrypt from 'bcryptjs';

export type UserRole = 'tenant' | 'owner' | 'agent' | 'admin';

export const USER_ROLES: readonly UserRole[] = ['tenant', 'owner', 'agent', 'admin'] as const;

export interface NotificationPreferences {
  emailUpdates: boolean;
  applicationAlerts: boolean;
  paymentReminders: boolean;
  maintenanceUpdates: boolean;
  securityAlerts: boolean;
}

export interface IUser extends Document {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  phone?: string;
  avatar?: string;
  bio?: string;
  address?: string;
  notificationPreferences?: NotificationPreferences;
  emergencyContact?: {
    name?: string;
    relationship?: string;
    phone?: string;
  };
  housingPreferences?: {
    preferredCity?: string;
    maxBudget?: number;
    minBedrooms?: number;
    petFriendly?: boolean;
  };
  recentlyViewed?: {
    property: mongoose.Types.ObjectId;
    viewedAt: Date;
  }[];
  localContacts?: {
    _id?: mongoose.Types.ObjectId;
    label: string;
    category: string;
    phone: string;
  }[];
  isActive: boolean;
  suspendedAt?: Date;
  verificationRole?: 'owner' | 'agent';
  verificationStatus?: 'pending' | 'verified' | 'rejected';
  verificationSubmittedAt?: Date;
  verificationDocuments?: { contentType: string; data: Buffer }[];
  verificationReviews?: {
    role?: 'owner' | 'agent';
    reviewer: mongoose.Types.ObjectId;
    decision: 'verified' | 'rejected';
    reason?: string;
    submittedAt: Date;
    reviewedAt: Date;
  }[];
  tokenVersion: number;
  passwordChangedAt?: Date;
  lastLoginAt?: Date;
  resetPasswordTokenHash?: string;
  resetPasswordExpiresAt?: Date;
  adminHistory?: {
    action: 'created' | 'updated' | 'activate' | 'suspend' | 'restore' | 'roleChanged' | 'supportNote';
    previousRole?: UserRole;
    newRole?: UserRole;
    previousStatus?: 'active' | 'inactive' | 'suspended';
    newStatus?: 'active' | 'suspended';
    reason?: string;
    actor: mongoose.Types.ObjectId;
    fields: string[];
    at: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidatePassword: string): Promise<boolean>;
  changedPasswordAfter(jwtIssuedAtSeconds?: number): boolean;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 8, select: false },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'tenant',
    },
    phone: { type: String, trim: true },
    avatar: { type: String },
    bio: { type: String, trim: true, maxlength: 500 },
    address: { type: String, trim: true, maxlength: 200 },
    notificationPreferences: {
      emailUpdates: { type: Boolean, default: true },
      applicationAlerts: { type: Boolean, default: true },
      paymentReminders: { type: Boolean, default: true },
      maintenanceUpdates: { type: Boolean, default: true },
      securityAlerts: { type: Boolean, default: true },
    },
    emergencyContact: {
      name: { type: String, trim: true, maxlength: 100 },
      relationship: { type: String, trim: true, maxlength: 60 },
      phone: { type: String, trim: true, maxlength: 20 },
    },
    housingPreferences: {
      preferredCity: { type: String, trim: true, maxlength: 80 },
      maxBudget: { type: Number, min: 0 },
      minBedrooms: { type: Number, min: 0, max: 20 },
      petFriendly: { type: Boolean, default: false },
    },
    recentlyViewed: [
      {
        property: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
        viewedAt: { type: Date, default: Date.now },
      },
    ],
    localContacts: [
      {
        label: { type: String, required: true, trim: true, maxlength: 80 },
        category: { type: String, required: true, trim: true, maxlength: 40 },
        phone: { type: String, required: true, trim: true, maxlength: 25 },
      },
    ],
    isActive: { type: Boolean, default: true },
    suspendedAt: { type: Date, select: false },
    verificationRole: { type: String, enum: ['owner', 'agent'], select: false },
    verificationStatus: { type: String, enum: ['pending', 'verified', 'rejected'], select: false },
    verificationSubmittedAt: { type: Date, select: false },
    verificationDocuments: {
      select: false, default: undefined,
      type: [{
        _id: false,
        contentType: { type: String, enum: ['image/jpeg', 'image/png', 'application/pdf'], required: true },
        data: { type: Buffer, required: true },
      }],
    },
    verificationReviews: {
      select: false, default: undefined,
      type: [{
        _id: false,
        role: { type: String, enum: ['owner', 'agent'] },
        reviewer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        decision: { type: String, enum: ['verified', 'rejected'], required: true },
        reason: { type: String, maxlength: 1000 },
        submittedAt: { type: Date, required: true },
        reviewedAt: { type: Date, required: true },
      }],
    },
    tokenVersion: { type: Number, default: 0 },
    passwordChangedAt: { type: Date },
    lastLoginAt: { type: Date },
    resetPasswordTokenHash: { type: String, select: false },
    resetPasswordExpiresAt: { type: Date, select: false },
    adminHistory: {
      select: false,
      default: undefined,
      type: [{
        _id: false,
        action: { type: String, enum: ['created', 'updated', 'activate', 'suspend', 'restore', 'roleChanged', 'supportNote'], required: true },
        previousRole: { type: String, enum: USER_ROLES },
        newRole: { type: String, enum: USER_ROLES },
        previousStatus: { type: String, enum: ['active', 'inactive', 'suspended'] },
        newStatus: { type: String, enum: ['active', 'suspended'] },
        reason: { type: String, trim: true, maxlength: 1000 },
        actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        fields: [String],
        at: { type: Date, required: true },
      }],
    },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, isActive: 1 });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  if (!this.isNew) {
    // Subtract 1s so tokens issued immediately after a password reset are not rejected
    this.passwordChangedAt = new Date(Date.now() - 1000);
  }
  next();
});

userSchema.methods.comparePassword = async function (candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.changedPasswordAfter = function (jwtIssuedAtSeconds?: number): boolean {
  if (!this.passwordChangedAt || !jwtIssuedAtSeconds) return false;
  const changedTimestamp = Math.floor(this.passwordChangedAt.getTime() / 1000);
  return changedTimestamp > jwtIssuedAtSeconds;
};

export const User = mongoose.model<IUser>('User', userSchema);
