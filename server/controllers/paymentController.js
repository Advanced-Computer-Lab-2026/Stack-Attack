// paymentController.js — logic for /api/payments
// Owner: Member 7 — Requests, Payments & Graduation

import WalletTransaction from '../models/WalletTransaction.js';
import { AppError } from '../middleware/errorHandler.js';
import { STUDENT_TYPES } from '../utils/constants.js';

// Req 89: View the logged-in student's wallet balance and transaction history
export const getMyWallet = async (req, res) => {
  // Req 89 is for advising students only (the Wallet page hides it from normal students too)
  if (req.user.studentType !== STUDENT_TYPES.ADVISING) {
    throw new AppError('Only advising students have a wallet', 403);
  }

  const items = await WalletTransaction.find({ student: req.user._id })
    .select('type amount description relatedModel relatedId balanceAfter createdAt')
    .sort({ createdAt: -1 });

  res.status(200).json({
    balance: req.user.walletBalance ?? 0,
    items,
    total: items.length,
  });
};
