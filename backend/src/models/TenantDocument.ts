import mongoose, { Document, Schema, Types } from 'mongoose';

export type TenantDocumentCategory = 'id_proof' | 'income_proof' | 'reference' | 'lease' | 'other';

export interface ITenantDocument extends Document {
  tenant: Types.ObjectId;
  title: string;
  category: TenantDocumentCategory;
  fileUrl: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const tenantDocumentSchema = new Schema<ITenantDocument>(
  {
    tenant: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: {
      type: String,
      enum: ['id_proof', 'income_proof', 'reference', 'lease', 'other'],
      default: 'other',
    },
    fileUrl: { type: String, required: true, trim: true, maxlength: 500 },
    notes: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

tenantDocumentSchema.index({ tenant: 1, createdAt: -1 });

export const TenantDocument = mongoose.model<ITenantDocument>('TenantDocument', tenantDocumentSchema);
