// ProtectedRoute.jsx — only lets the right users into a page
// Owner: Whole team (shared)
//
// Used in routes.jsx. roles / studentTypes come from the route config, e.g.
//   { roles: ['student'], studentTypes: ['advising'] }
// Not logged in -> login page. Wrong role -> their own home page.

import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { homePathFor } from '../routes';

export default function ProtectedRoute({ roles, studentTypes, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="center-screen">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;

  const roleOk = !roles || roles.includes(user.role);
  const typeOk = !studentTypes || user.role !== 'student' || studentTypes.includes(user.studentType);
  if (!roleOk || !typeOk) return <Navigate to={homePathFor(user)} replace />;

  return children;
}
