import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IPropertyReview extends Document {
  property: Types.ObjectId;
  tenant: Types.ObjectId;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

const propertyReviewSchema = new Schema<IPropertyReview>(
  {
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    tenant: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, maxlength: 600 },
  },
  { timestamps: true }
);

propertyReviewSchema.index({ property: 1, tenant: 1 }, { unique: true });

export const PropertyReview = mongoose.model<IPropertyReview>('PropertyReview', propertyReviewSchema);
