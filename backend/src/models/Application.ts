import mongoose, { Document, Schema, Types } from 'mongoose';

export type ApplicationStatus = 'submitted' | 'under_review' | 'approved' | 'rejected';

export interface IApplication extends Document {
  property: Types.ObjectId;
  applicant: Types.ObjectId;
  moveInDate: Date;
  monthlyIncome?: number;
  notes?: string;
  status: ApplicationStatus;
  reviewedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const applicationSchema = new Schema<IApplication>(
  {
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    applicant: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    moveInDate: { type: Date, required: true },
    monthlyIncome: { type: Number, min: 0 },
    notes: { type: String },
    status: {
      type: String,
      enum: ['submitted', 'under_review', 'approved', 'rejected'],
      default: 'submitted',
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Application = mongoose.model<IApplication>('Application', applicationSchema);
