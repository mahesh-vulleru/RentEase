import mongoose, { Document, Schema, Types } from 'mongoose';

export type LeaseStatus = 'active' | 'pending' | 'expired' | 'terminated';

export interface ILease extends Document {
  property: Types.ObjectId;
  tenant: Types.ObjectId;
  owner: Types.ObjectId;
  agent?: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  monthlyRent: number;
  securityDeposit: number;
  status: LeaseStatus;
  terms?: string;
  createdAt: Date;
  updatedAt: Date;
}

const leaseSchema = new Schema<ILease>(
  {
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    tenant: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    agent: { type: Schema.Types.ObjectId, ref: 'User' },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    monthlyRent: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['active', 'pending', 'expired', 'terminated'],
      default: 'pending',
    },
    terms: { type: String },
  },
  { timestamps: true }
);

export const Lease = mongoose.model<ILease>('Lease', leaseSchema);
