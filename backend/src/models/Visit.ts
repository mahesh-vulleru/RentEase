import mongoose, { Document, Schema, Types } from 'mongoose';

export type VisitStatus = 'Pending' | 'Confirmed' | 'Cancelled' | 'Completed';

export interface IVisitHistoryEntry {
  previousStatus?: VisitStatus;
  status: VisitStatus;
  changedBy: Types.ObjectId;
  changedAt: Date;
  note?: string;
}

export interface IVisit extends Document {
  agent: Types.ObjectId;
  property: Types.ObjectId;
  tenantName: string;
  tenantEmail: string;
  tenantPhone?: string;
  visitDate: Date;
  timeSlot: string;
  status: VisitStatus;
  notes?: string;
  history: IVisitHistoryEntry[];
  feedback?: {
    rating: number;
    comment?: string;
    submittedAt: Date;
  };
  createdAt: Date;
  updatedAt: Date;
}

const visitSchema = new Schema<IVisit>(
  {
    agent: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    tenantName: { type: String, required: true, trim: true },
    tenantEmail: { type: String, required: true, trim: true, lowercase: true },
    tenantPhone: { type: String, trim: true },
    visitDate: { type: Date, required: true, index: true },
    timeSlot: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Cancelled', 'Completed'],
      default: 'Pending',
    },
    notes: { type: String, trim: true },
    history: [
      {
        previousStatus: { type: String, enum: ['Pending', 'Confirmed', 'Cancelled', 'Completed'] },
        status: { type: String, enum: ['Pending', 'Confirmed', 'Cancelled', 'Completed'], required: true },
        changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        changedAt: { type: Date, default: Date.now },
        note: { type: String },
      },
    ],
    feedback: {
      rating: { type: Number, min: 1, max: 5 },
      comment: { type: String, trim: true, maxlength: 400 },
      submittedAt: { type: Date },
    },
  },
  { timestamps: true }
);

// Enforce the existing slot conflict rule even when two confirmations race.
visitSchema.index(
  { property: 1, visitDate: 1, timeSlot: 1 },
  { unique: true, partialFilterExpression: { status: 'Confirmed' } }
);

export const Visit = mongoose.model<IVisit>('Visit', visitSchema);
