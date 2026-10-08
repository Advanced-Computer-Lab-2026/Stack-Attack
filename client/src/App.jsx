// App.jsx — every page route: which URL shows which page
// Owner: Whole team (shared)
//
// You normally don't edit this file: add your page to routes.jsx instead.

import { Navigate, Route, Routes } from 'react-router-dom';
import GlassLink from './components/GlassLink';
import { useAuth } from './context/AuthContext';
import { appRoutes, homePathFor } from './routes';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';

// "/": logged-in users go to their home; everyone else goes to the login page
function Home() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={user ? homePathFor(user) : '/login'} replace />;
}

function NotFound() {
  const { user } = useAuth();
  return (
    <div className="card notfound">
      <div className="code">4<span>0</span>4</div>
      <h1>This slot is empty</h1>
      <p className="muted">The page you are looking for does not exist or has moved.</p>
      <div className="row">
        <GlassLink to={homePathFor(user)}>Go to my home</GlassLink>
      </div>
    </div>
  );
}

export default function App() {
  return (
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
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
