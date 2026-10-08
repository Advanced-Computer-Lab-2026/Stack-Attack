// App.jsx — every page route: which URL shows which page
// Owner: Whole team (shared)
//
// You normally don't edit this file: add your page to routes.jsx instead.

import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { appRoutes, homePathFor } from './routes';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import NotFoundPage from './pages/NotFoundPage';
import { applyPageMeta } from './lib/pageMeta';
import SiteBackground from './components/SiteBackground';

function Home() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={user ? homePathFor(user) : '/login'} replace />;
}

export default function App() {
  const { pathname } = useLocation();

  // a clear browser-tab title and search description for every page
  useEffect(() => {
    applyPageMeta(pathname);
  }, [pathname]);

  return (
    <>
    {/* moving Aether Flow particles: beige (light) / space grey (dark), like the login page.
        The login pages have their own theme, so it isn't drawn there. */}
    {!['/login', '/forgot-password'].includes(pathname) && <SiteBackground />}
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/" element={<Home />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        {appRoutes.map((r) => (
          <Route
            key={r.path}
            path={r.path}
            element={
              <ProtectedRoute roles={r.roles} studentTypes={r.studentTypes}>
                {r.element}
              </ProtectedRoute>
            }
          />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
    </>
  );
}
