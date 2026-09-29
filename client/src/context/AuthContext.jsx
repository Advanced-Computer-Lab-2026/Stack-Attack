// AuthContext.jsx — who is logged in and their token, readable by any page
// Owner: Member 2 — Login & Accounts (base version written with the foundation)
//
// In any component:
//   const { user, isLoggedIn, logout } = useAuth();
//   user.role  ->  'student' | 'advisor' | 'coordinator' | 'admin'
//
// Member 2 TODO:
//   - LoginPage calls POST /api/auth/login, then saveSession(token, user)
//   - GET /api/auth/me must return the logged-in user (used below on page reload)
//   - logout(): also call POST /api/auth/logout once that route exists (Req 3)

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { TOKEN_KEY } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true until we know if a saved token is valid

  const saveSession = useCallback((token, loggedInUser) => {
    localStorage.setItem(TOKEN_KEY, token);
    setUser(loggedInUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  // On page load / refresh: if a token is saved, ask the server who it belongs to
  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((res) => setUser(res.data.user ?? res.data))
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [logout]);

  // api.js fires this when the server says the token is no longer valid
  useEffect(() => {
    const onForcedLogout = () => setUser(null);
    window.addEventListener('auth:logout', onForcedLogout);
    return () => window.removeEventListener('auth:logout', onForcedLogout);
  }, []);

  const value = useMemo(
    () => ({ user, loading, isLoggedIn: Boolean(user), saveSession, setUser, logout }),
    [user, loading, saveSession, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
