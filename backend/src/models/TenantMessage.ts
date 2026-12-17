import mongoose, { Document, Schema, Types } from 'mongoose';

export type TenantMessageCategory = 'lease' | 'payment' | 'maintenance' | 'general';

export interface ITenantMessage extends Document {
  tenant: Types.ObjectId;
  subject: string;
  category: TenantMessageCategory;
  message: string;
  status: 'sent' | 'acknowledged';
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
    status: { type: String, enum: ['sent', 'acknowledged'], default: 'sent' },
  },
  { timestamps: true }
);

tenantMessageSchema.index({ tenant: 1, createdAt: -1 });

export const TenantMessage = mongoose.model<ITenantMessage>('TenantMessage', tenantMessageSchema);
