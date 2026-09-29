// auth.js — verifies the login token; requireRole() for staff-only routes
// Owner: Member 2 — Login & Accounts (base version written with the foundation)
//
// Usage in any route file:
//   import { protect, requireRole } from '../middleware/auth.js';
//   router.get('/', protect, requireRole('coordinator', 'admin'), asyncHandler(listStudents));
//
// After protect runs, req.user is the logged-in User document (no password).

import jwt from 'jsonwebtoken';
import User, { ROLES } from '../models/User.js';
import { AppError } from './errorHandler.js';

export function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
}

export async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new AppError('You are not logged in', 401);

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      throw new AppError('Your session has expired, please log in again', 401);
    }

    const user = await User.findById(payload.id);
    if (!user) throw new AppError('This account no longer exists', 401);
    // Req 10: a deactivated account is logged out on its next request
    if (!user.isActive) throw new AppError('This account has been deactivated', 403);

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowed) {
  for (const role of allowed) {
    if (!Object.values(ROLES).includes(role)) throw new Error(`requireRole: unknown role "${role}"`);
  }
  return (req, res, next) => {
    if (!req.user || !allowed.includes(req.user.role)) {
      return next(new AppError('You do not have permission to do this', 403));
    }
    next();
  };
}
