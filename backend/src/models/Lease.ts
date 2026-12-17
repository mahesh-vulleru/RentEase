import mongoose, { Document, Schema, Types } from 'mongoose';

export type LeaseStatus = 'active' | 'pending' | 'expired' | 'terminated';
export type LeaseRenewalStatus = 'none' | 'requested' | 'move_out_notice' | 'approved' | 'declined';
export type DepositStatus = 'held' | 'partial_refund' | 'refunded';

export interface ILease extends Document {
  property: Types.ObjectId;
  tenant: Types.ObjectId;
  owner: Types.ObjectId;
  agent?: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  monthlyRent: number;
  securityDeposit: number;
  depositStatus?: DepositStatus;
  depositPaidDate?: Date;
  depositNotes?: string;
  status: LeaseStatus;
  terms?: string;
  renewalStatus?: LeaseRenewalStatus;
  renewalTermMonths?: number;
  renewalNote?: string;
  renewalRequestedAt?: Date;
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
    depositStatus: {
      type: String,
      enum: ['held', 'partial_refund', 'refunded'],
      default: 'held',
    },
    depositPaidDate: { type: Date },
    depositNotes: { type: String, trim: true, maxlength: 300 },
    status: {
      type: String,
      enum: ['active', 'pending', 'expired', 'terminated'],
      default: 'pending',
    },
    terms: { type: String },
    renewalStatus: {
      type: String,
      enum: ['none', 'requested', 'move_out_notice', 'approved', 'declined'],
      default: 'none',
    },
    renewalTermMonths: { type: Number, min: 1, max: 36 },
    renewalNote: { type: String, trim: true, maxlength: 500 },
    renewalRequestedAt: { type: Date },
  },
  { timestamps: true }
);

export const Lease = mongoose.model<ILease>('Lease', leaseSchema);
