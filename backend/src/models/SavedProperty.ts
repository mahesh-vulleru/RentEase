import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ISavedProperty extends Document {
  tenant: Types.ObjectId;
  property: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const savedPropertySchema = new Schema<ISavedProperty>(
  {
    tenant: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
  },
  { timestamps: true }
);

savedPropertySchema.index({ tenant: 1, property: 1 }, { unique: true });

export const SavedProperty = mongoose.model<ISavedProperty>('SavedProperty', savedPropertySchema);
