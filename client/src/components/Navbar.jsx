// Navbar.jsx — the dark-green sidebar (links grouped into sections) + the top bar
// Owner: Whole team (shared)
//
// The links still come from routes.jsx: add `nav: 'Label'` to a route and it
// appears here for the roles allowed to open it. SECTIONS below only decides
// which group a link sits in and which icon it gets.
// On phones and tablets the sidebar slides in from the menu button and
// closes on a link click, the Escape key, or a tap outside it.

import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { navLinksFor, homePathFor } from '../routes';
import NotificationBell from './NotificationBell';
import ThemeToggle from './ThemeToggle';
import Icon, { BrandMark } from './Icons';

const SECTIONS = [
  { label: 'Overview', paths: ['/home'] },
  { label: 'My studies', paths: ['/my-schedule', '/swaps', '/preferences', '/academic-history', '/wallet'] },
  { label: 'Advising', paths: ['/advising', '/dashboard', '/requests', '/graduation'] },
  { label: 'Management', paths: ['/students', '/advisors', '/templates', '/catalogue', '/offerings'] },
  { label: 'Account', paths: ['/notifications', '/profile'] },
];

export const NAV_ICONS = {
  '/home': 'home',
  '/my-schedule': 'calendar',
  '/swaps': 'swap',
  '/preferences': 'star',
  '/academic-history': 'book',
  '/wallet': 'wallet',
  '/advising': 'users',
  '/dashboard': 'chart',
  '/requests': 'inbox',
  '/graduation': 'cap',
  '/students': 'users',
  '/advisors': 'advisor',
  '/templates': 'grid',
  '/catalogue': 'library',
  '/offerings': 'layers',
  '/notifications': 'bell',
  '/profile': 'user',
};

const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

function groupLinks(links) {
  const used = new Set();
  const groups = SECTIONS.map((s) => {
    const items = s.paths.map((p) => links.find((l) => l.path === p)).filter(Boolean);
    items.forEach((l) => used.add(l.path));
    return { label: s.label, items };
  });
  const rest = links.filter((l) => !used.has(l.path));
  if (rest.length) groups.push({ label: 'More', items: rest });
  return groups.filter((g) => g.items.length > 0);
}

export default function Navbar({ progressRef, scrolled = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const menuBtnRef = useRef(null);
  const closeBtnRef = useRef(null);

  const links = navLinksFor(user);
  const groups = groupLinks(links);
  const current = links.find((l) => pathname === l.path || pathname.startsWith(`${l.path}/`));
  const roleLabel = user.role === 'student' ? `${user.studentType} student` : user.role;
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // close the phone menu whenever the page changes
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // while the phone menu is open: lock the page scroll, Escape closes it,
  // and keyboard focus moves into the menu and back to the button afterwards
  useEffect(() => {
    if (!open) return undefined;
    document.body.classList.add('nav-open');
    closeBtnRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const menuButton = menuBtnRef.current;
    return () => {
      document.body.classList.remove('nav-open');
      document.removeEventListener('keydown', onKey);
      menuButton?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        className={`sidebar-scrim${open ? ' show' : ''}`}
        aria-label="Close menu"
        tabIndex={-1}
        onClick={() => setOpen(false)}
      />

      <aside id="app-sidebar" className={`sidebar${open ? ' open' : ''}`} aria-label="Sidebar">
        <div className="sidebar-head">
          <Link to={homePathFor(user)} className="navbar-brand" aria-label="Stack Attack, go to home">
            <BrandMark />
            <span className="brand-text">
              Stack Attack
              <small>GUC schedules</small>
            </span>
          </Link>
          <button ref={closeBtnRef} type="button" className="icon-btn sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu">
            <Icon name="close" />
          </button>
        </div>

        <nav className="sidebar-nav navbar-links-list" aria-label="Main">
          {groups.map((g) => (
            <div key={g.label} className="nav-section">
              <p className="nav-section-label" id={`nav-${g.label.replace(/\s+/g, '-').toLowerCase()}`}>{g.label}</p>
              <ul aria-labelledby={`nav-${g.label.replace(/\s+/g, '-').toLowerCase()}`}>
                {g.items.map((link) => (
                  <li key={link.path}>
                    <NavLink to={link.path} className="nav-link">
                      <span className="nav-icon">
                        <Icon name={NAV_ICONS[link.path]} />
                      </span>
                      <span>{link.nav}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <Link to="/profile" className="user-chip" title="My profile">
            <span className="avatar" aria-hidden="true">{initials(user.fullName)}</span>
            <span className="user-text">
              <span className="user-name" title={user.fullName}>{user.fullName}</span>
              <span className="role">{roleLabel}</span>
            </span>
          </Link>
          <button type="button" className="icon-btn" onClick={handleLogout} aria-label="Log out" title="Log out">
            <Icon name="logout" />
          </button>
        </div>
      </aside>

      <header className={`navbar${scrolled ? ' scrolled' : ''}`}>
        <div className="navbar-inner">
          <button
            ref={menuBtnRef}
            type="button"
            className="icon-btn menu-btn"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-controls="app-sidebar"
            aria-expanded={open}
          >
            <Icon name="menu" />
          </button>
          <Link to={homePathFor(user)} className="navbar-brand topbar-brand" aria-label="Stack Attack, go to home">
            <BrandMark />
            <span className="brand-text">Stack Attack</span>
          </Link>
          <p className="topbar-crumb">
            {today}
            {current && (
              <>
                {' · '}
                <strong>{current.nav}</strong>
              </>
            )}
          </p>

          <div className="navbar-user">
            <ThemeToggle />
            <NotificationBell />
            <Link to="/profile" className="user-chip" title="My profile">
              <span className="avatar" aria-hidden="true">{initials(user.fullName)}</span>
              <span className="user-text">
                <span className="user-name">{user.fullName}</span>
                <span className="role">{roleLabel}</span>
              </span>
              <span className="sr-only">My profile</span>
            </Link>
          </div>
        </div>
        <span ref={progressRef} className="scroll-progress" aria-hidden="true" />
      </header>
    </>
  );
}
