// Navbar.jsx — top navigation, changes per user role
// Owner: Whole team (shared)
//
// The links come from routes.jsx: add `nav: 'Label'` to a route and it
// appears here for the roles allowed to open it.

import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { navLinksFor, homePathFor } from '../routes';
import NotificationBell from './NotificationBell';
import Button from './Button';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const roleLabel = user.role === 'student' ? `${user.studentType} student` : user.role;

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to={homePathFor(user)} className="navbar-brand">Schedule Manager</Link>
        <nav className="navbar-links" aria-label="Main">
          {navLinksFor(user).map((link) => (
            <NavLink key={link.path} to={link.path}>
              {link.nav}
            </NavLink>
          ))}
        </nav>
        <div className="navbar-user">
          <NotificationBell />
          <div>
            <div>{user.fullName}</div>
            <div className="role">{roleLabel}</div>
          </div>
          <Button variant="secondary" size="sm" onClick={handleLogout}>Log out</Button>
        </div>
      </div>
    </header>
  );
}
