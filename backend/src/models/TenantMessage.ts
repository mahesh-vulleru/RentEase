import mongoose, { Document, Schema, Types } from 'mongoose';

export type TenantMessageCategory = 'lease' | 'payment' | 'maintenance' | 'general';
const statuses = ['sent', 'acknowledged', 'resolved'] as const;
type IssueStatus = typeof statuses[number];

export interface ITenantMessage extends Document {
  tenant: Types.ObjectId;
  subject: string;
  category: TenantMessageCategory;
  message: string;
  status: IssueStatus;
  supportHistory?: {
    actor: Types.ObjectId;
    previousStatus: IssueStatus;
    status: IssueStatus;
    note?: string;
    at: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const tenantMessageSchema = new Schema<ITenantMessage>(
  {
    tenant: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    category: {
      type: String,
      enum: ['lease', 'payment', 'maintenance', 'general'],
      default: 'general',
    },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    status: { type: String, enum: statuses, default: 'sent' },
    supportHistory: {
      select: false, default: undefined,
      type: [{
        _id: false,
        actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        previousStatus: { type: String, enum: statuses, required: true },
        status: { type: String, enum: statuses, required: true },
        note: { type: String, trim: true, maxlength: 1000 },
        at: { type: Date, required: true },
      }],
    },
  },
  { timestamps: true }
);

tenantMessageSchema.index({ tenant: 1, createdAt: -1 });

export const TenantMessage = mongoose.model<ITenantMessage>('TenantMessage', tenantMessageSchema);
