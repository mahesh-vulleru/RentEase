import mongoose, { Document, Schema, Types } from 'mongoose';

export type ApplicationStatus = 'submitted' | 'under_review' | 'approved' | 'rejected' | 'withdrawn';

export interface IApplication extends Document {
  property: Types.ObjectId;
  applicant: Types.ObjectId;
  owner?: Types.ObjectId;
  moveInDate: Date;
  monthlyIncome?: number;
  occupants?: number;
  employmentStatus?: string;
  notes?: string;
  status: ApplicationStatus;
  reviewedBy?: Types.ObjectId;
  withdrawnAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const applicationSchema = new Schema<IApplication>(
  {
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    applicant: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    owner: { type: Schema.Types.ObjectId, ref: 'User' },
    moveInDate: { type: Date, required: true },
    monthlyIncome: { type: Number, min: 0 },
    occupants: { type: Number, min: 1, max: 20, default: 1 },
    employmentStatus: { type: String, trim: true, maxlength: 100 },
    notes: { type: String, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ['submitted', 'under_review', 'approved', 'rejected', 'withdrawn'],
      default: 'submitted',
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    withdrawnAt: { type: Date },
  },
  { timestamps: true }
);

applicationSchema.index({ applicant: 1, createdAt: -1 });
applicationSchema.index({ property: 1, applicant: 1 });
applicationSchema.index({ owner: 1, status: 1 });

export const Application = mongoose.model<IApplication>('Application', applicationSchema);
