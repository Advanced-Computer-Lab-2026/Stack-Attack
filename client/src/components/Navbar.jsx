// Navbar.jsx — top navigation, changes per user role
// Owner: Whole team (shared)
//
// The links come from routes.jsx: add `nav: 'Label'` to a route and it
// appears here for the roles allowed to open it.
// A glowing indicator slides under the active link. On phones the links
// move to a second row that scrolls sideways.

import { useLayoutEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { navLinksFor } from '../routes';
import NotificationBell from './NotificationBell';
import Button from './Button';
import ThemeToggle from './ThemeToggle';
import BrandLogo from './BrandLogo';

const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

export default function Navbar({ progressRef, scrolled = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const linksRef = useRef(null);
  const indicatorRef = useRef(null);
  const links = navLinksFor(user);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // Move the glowing indicator under the active link (and keep it in view on phones)
  useLayoutEffect(() => {
    const bar = linksRef.current;
    const pill = indicatorRef.current;
    if (!bar || !pill) return undefined;

    const place = () => {
      const active = bar.querySelector('a.active');
      if (!active) {
        pill.style.opacity = '0';
        bar.classList.remove('has-indicator');
        return;
      }
      pill.style.width = `${active.offsetWidth}px`;
      pill.style.transform = `translateX(${active.offsetLeft}px)`;
      pill.style.opacity = '1';
      bar.classList.add('has-indicator');
      requestAnimationFrame(() => pill.classList.add('ready'));
    };

    place();
    bar.querySelector('a.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [pathname, links.length]);

  const roleLabel = user.role === 'student' ? `${user.studentType} student` : user.role;

  return (
    <header className={`navbar${scrolled ? ' scrolled' : ''}`}>
      <div className="navbar-inner">
        <Link to="/home" className="navbar-brand" aria-label="Stack Attack home">
          <BrandLogo />
          <span className="brand-text">Stack Attack</span>
        </Link>

        <nav className="navbar-links" aria-label="Main" ref={linksRef}>
          <span ref={indicatorRef} className="nav-indicator" aria-hidden="true" />
          {links.map((link) => (
            <NavLink key={link.path} to={link.path}>
              {link.nav}
            </NavLink>
          ))}
        </nav>

        <div className="navbar-user">
          <ThemeToggle />
          <NotificationBell />
          <Link to="/profile" className="user-chip" title="My profile">
            <span className="avatar" aria-hidden="true">{initials(user.fullName)}</span>
            <div className="user-text">
              <div className="user-name" title={user.fullName}>{user.fullName}</div>
              <div className="role">{roleLabel}</div>
            </div>
          </Link>
          <Button variant="secondary" size="sm" onClick={handleLogout}>Log out</Button>
        </div>
      </div>
      <span ref={progressRef} className="scroll-progress" aria-hidden="true" />
    </header>
  );
}
