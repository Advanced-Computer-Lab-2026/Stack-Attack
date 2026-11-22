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

// Logging out in one tab logs out every open tab at once (the cookie is shared by all of them).
const LOGOUT_SIGNAL = 'sa-logout';
const tellOtherTabs = () => {
  try {
    localStorage.setItem(LOGOUT_SIGNAL, String(Date.now()));
  } catch {
    /* storage blocked: the other tabs notice on their next request (401) */
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true until we know if the cookie is still valid

  // On page load: is there a valid login cookie? The login is kept for every tab, a typed
  // address, a refresh, and coming back from another site (e.g. Google Calendar, Req 116),
  // until the user logs out or the session ends (1 day, password reset, deactivation).
  useEffect(() => {
    authApi
      .getMe()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // Another tab logged out: show the login page here too
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === LOGOUT_SIGNAL) setUser(null);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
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
    tellOtherTabs();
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
