// WalletTransaction.js — one credit or debit on a student's wallet
// Owner: Member 7 — Requests, Payments & Graduation
//
// Req 89. The current balance is stored on User.walletBalance; this
// collection is the history. Whenever the balance changes, create one of
// these with balanceAfter = the new balance.

import mongoose from 'mongoose';

const { Schema } = mongoose;

const walletTransactionSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['credit', 'debit'], required: true }, // credit = refund in, debit = payment out
    amount: { type: Number, required: true, min: 0.01 },
    description: { type: String, required: true, trim: true },
    // what it relates to, e.g. { relatedModel: 'Payment', relatedId: payment._id }
    relatedModel: { type: String, enum: ['Payment', 'ExtraHoursRequest', null], default: null },
    relatedId: { type: Schema.Types.ObjectId, default: null },
    balanceAfter: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

walletTransactionSchema.index({ student: 1, createdAt: -1 });

export default mongoose.model('WalletTransaction', walletTransactionSchema);
