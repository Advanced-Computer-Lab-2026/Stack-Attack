// Payment.js — one extra-hours financial record (paid, deferred, refunded...)
// Owner: Member 3 creates them (Req 90-94, 97); Member 7 lists, refunds and
// cancels them (Req 98-102, 127).
//
// One record per settlement attempt for an ExtraHoursRequest:
//  - pay now by wallet:   method 'wallet',  status 'Paid' immediately (needs enough balance)
//  - pay now by gateway:  method 'gateway', status 'Pending' -> 'Paid' / 'Failed' / 'Cancelled'
//                         (a retry, Req 93, creates a NEW record)
//  - next installment:    settlementOption 'Next installment', status 'Outstanding',
//                         deferredChargeReference + installment set (Req 92)
//  - refund (Req 102):    'Paid' -> 'Refunded', money back to the wallet, only once
//  - cancel deferral:     'Outstanding' -> 'Cancelled', no wallet credit
//
// SECURITY (Req 91): never store card numbers, CVVs or gateway passwords here.
// Only the gateway's own transaction reference.

import mongoose from 'mongoose';
import { PAYMENT_METHODS, PAYMENT_STATUSES, SETTLEMENT_OPTIONS } from '../utils/constants.js';

const { Schema } = mongoose;

const paymentSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    request: { type: Schema.Types.ObjectId, ref: 'ExtraHoursRequest', required: true },
    amount: { type: Number, required: true, min: 0.01 }, // EGP

    settlementOption: { type: String, enum: Object.values(SETTLEMENT_OPTIONS), required: true },
    method: { type: String, enum: [...PAYMENT_METHODS, null], default: null }, // null for deferred charges
    status: { type: String, enum: PAYMENT_STATUSES, required: true },

    transactionReference: { type: String, default: null }, // wallet or gateway reference (Req 94, 99)
    deferredChargeReference: { type: String, default: null }, // Req 92, 99
    installment: { type: String, default: null }, // e.g. 'Spring 2027 — installment 1'

    paidAt: { type: Date, default: null },
    failedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    refundedAt: { type: Date, default: null },
    reversedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // who refunded or cancelled (Req 102)
    reversalNote: { type: String, default: '' },
  },
  { timestamps: true }
);

paymentSchema.index({ status: 1, settlementOption: 1, createdAt: -1 });
paymentSchema.index({ student: 1, createdAt: -1 });
paymentSchema.index({ transactionReference: 1 }, { sparse: true });
paymentSchema.index({ deferredChargeReference: 1 }, { sparse: true });

export default mongoose.model('Payment', paymentSchema);
