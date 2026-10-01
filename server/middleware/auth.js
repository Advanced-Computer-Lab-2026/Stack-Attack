// auth.js — login check + role check, and the token/cookie helpers
// Owner: Member 2 — Login & Accounts
//
// The JWT carries { id, tv }. `tv` is the user's tokenVersion: logout and
// password reset bump it, so every older token stops working (Req 3).
// Deactivating an account (Req 10) also cuts existing sessions immediately,
// because protect() re-checks isActive on every request.

import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const COOKIE_NAME = 'token';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const secret = () => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set in .env');
  return process.env.JWT_SECRET;
};

const baseCookieOptions = () => ({
  httpOnly: true, // JavaScript in the browser cannot read it
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
});

// user must have been loaded with .select('+tokenVersion')
export const signToken = (user) =>
  jwt.sign({ id: user._id, tv: user.tokenVersion }, secret(), { expiresIn: '1d' });

export const setAuthCookie = (res, token) =>
  res.cookie(COOKIE_NAME, token, { ...baseCookieOptions(), maxAge: ONE_DAY_MS });

export const clearAuthCookie = (res) => res.clearCookie(COOKIE_NAME, baseCookieOptions());

// Use on any route that needs a logged-in user. Sets req.user.
export const protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    const token =
      req.cookies?.[COOKIE_NAME] || (header?.startsWith('Bearer ') ? header.slice(7) : null);
    if (!token) return res.status(401).json({ message: 'Please log in first' });

    let payload;
    try {
      payload = jwt.verify(token, secret());
    } catch {
      return res.status(401).json({ message: 'Session expired, please log in again' });
    }

    const user = await User.findById(payload.id).select('+tokenVersion');
    if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
      return res.status(401).json({ message: 'Session expired, please log in again' });
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

// Use after protect:  router.get('/x', protect, restrictTo(ROLES.COORDINATOR, ROLES.ADMIN), handler)
export const restrictTo = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission to do this' });
  }
  next();
};

// Alias for backward compatibility with existing routes
export { restrictTo as requireRole };