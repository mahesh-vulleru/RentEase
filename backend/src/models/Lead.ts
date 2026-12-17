import mongoose, { Document, Schema, Types } from 'mongoose';

export type LeadStatus = 'New' | 'Contacted' | 'Interested' | 'Converted' | 'Lost';

export interface ILead extends Document {
  agent: Types.ObjectId;
  name: string;
  email: string;
  phone?: string;
  interestedProperty?: Types.ObjectId;
  source: string;
  status: LeadStatus;
  lastContactDate?: Date;
  followUpDate?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const leadSchema = new Schema<ILead>(
  {
    agent: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    interestedProperty: { type: Schema.Types.ObjectId, ref: 'Property' },
    source: { type: String, default: 'Website', trim: true },
    status: {
      type: String,
      enum: ['New', 'Contacted', 'Interested', 'Converted', 'Lost'],
      default: 'New',
    },
    lastContactDate: { type: Date },
    followUpDate: { type: Date },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

export const Lead = mongoose.model<ILead>('Lead', leadSchema);
