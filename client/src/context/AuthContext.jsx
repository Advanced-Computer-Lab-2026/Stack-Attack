// AuthContext.jsx — who is logged in, readable by any page
// Owner: Member 2 — Login & Accounts
//
// In any component:
//   const { user, isLoggedIn, login, logout } = useAuth();
//   user.role  ->  'student' | 'advisor' | 'coordinator' | 'admin'
//
// The login itself lives in an httpOnly cookie the server sets, so on every
// page load we simply ask the server "who am I?" (GET /api/auth/me).
//
// LoginPage usage:
//   const { login } = useAuth();
//   const user = await login(email, password);   // throws on wrong password etc.
//   navigate(homePathFor(user));

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '../services/authApi';

const AuthContext = createContext(null);
const SESSION_KEY = 'sa-tab-session';
const markTab = (on) => {
  try {
    if (on) sessionStorage.setItem(SESSION_KEY, '1');
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage blocked */
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true until we know if the cookie is still valid

  // On page load / refresh: is there a valid login cookie?
  // Opening the site fresh (a new tab or window) always starts at the login page:
  // the old session is ended and you log in again. Refreshing a page in the same
  // tab keeps you logged in (sessionStorage lives as long as the tab).
  useEffect(() => {
    let openedBefore = false;
    try {
      openedBefore = sessionStorage.getItem(SESSION_KEY) === '1';
    } catch {
      /* storage blocked: behave like a fresh visit */
    }
    if (!openedBefore) {
      authApi.logout().catch(() => {}); // ends any session left from last time
      setUser(null);
      setLoading(false);
      return;
    }
    authApi
      .getMe()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // api.js fires this when the server says the session is no longer valid
  useEffect(() => {
    const onForcedLogout = () => setUser(null);
    window.addEventListener('auth:logout', onForcedLogout);
    return () => window.removeEventListener('auth:logout', onForcedLogout);
  }, []);

  // Req 1. Returns the user so the caller can redirect; throws on failure.
  const login = useCallback(async (email, password) => {
    const data = await authApi.login(email, password);
    markTab(true);
    setUser(data.user);
    return data.user;
  }, []);

  // Req 3. Clears the user even if the server call fails (e.g. server down).
  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* already logged out on the server, or unreachable: still log out locally */
    }
    markTab(false);
    setUser(null);
  }, []);

  // Re-read the profile, e.g. after something on it changed
  const refreshUser = useCallback(async () => {
    const data = await authApi.getMe();
    setUser(data.user);
    return data.user;
  }, []);

  const value = useMemo(
    () => ({ user, loading, isLoggedIn: Boolean(user), login, logout, refreshUser }),
    [user, loading, login, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
