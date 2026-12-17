import mongoose, { Document, Schema, Types } from 'mongoose';

export type AgreementStatus = 'Draft' | 'Pending' | 'Active' | 'Expired' | 'Terminated';

export const AGREEMENT_TRANSITIONS: Record<AgreementStatus, AgreementStatus[]> = {
  Draft: ['Pending', 'Active', 'Terminated'],
  Pending: ['Active', 'Terminated', 'Draft'],
  Active: ['Expired', 'Terminated'],
  Expired: [],
  Terminated: [],
};

export interface IAgreement extends Document {
  agent: Types.ObjectId;
  property: Types.ObjectId;
  tenantName: string;
  tenantEmail: string;
  tenantPhone?: string;
  monthlyRent: number;
  securityDeposit: number;
  startDate: Date;
  endDate: Date;
  status: AgreementStatus;
  documentRef?: {
    fileName?: string;
    url?: string;
    uploadedAt?: Date;
  };
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const agreementSchema = new Schema<IAgreement>(
  {
    agent: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    tenantName: { type: String, required: true, trim: true },
    tenantEmail: { type: String, required: true, trim: true, lowercase: true },
    tenantPhone: { type: String, trim: true },
    monthlyRent: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, required: true, min: 0 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['Draft', 'Pending', 'Active', 'Expired', 'Terminated'],
      default: 'Draft',
    },
    documentRef: {
      fileName: { type: String, trim: true },
      url: { type: String, trim: true },
      uploadedAt: { type: Date },
    },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

export const Agreement = mongoose.model<IAgreement>('Agreement', agreementSchema);
