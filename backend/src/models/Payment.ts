import mongoose, { Document, Schema, Types } from 'mongoose';

export type PaymentStatus = 'paid' | 'pending' | 'overdue' | 'refunded';
export type PaymentMethod = 'card' | 'bank_transfer' | 'ach' | 'cash';

export interface IPayment extends Document {
  lease: Types.ObjectId;
  tenant: Types.ObjectId;
  owner: Types.ObjectId;
  amount: number;
  dueDate: Date;
  paidDate?: Date;
  status: PaymentStatus;
  method?: PaymentMethod;
  transactionRef?: string;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    lease: { type: Schema.Types.ObjectId, ref: 'Lease', required: true },
    tenant: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 0 },
    dueDate: { type: Date, required: true },
    paidDate: { type: Date },
    status: {
      type: String,
      enum: ['paid', 'pending', 'overdue', 'refunded'],
      default: 'pending',
    },
    method: {
      type: String,
      enum: ['card', 'bank_transfer', 'ach', 'cash'],
    },
    transactionRef: { type: String },
  },
  { timestamps: true }
);

export const Payment = mongoose.model<IPayment>('Payment', paymentSchema);
