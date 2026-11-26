// Navbar.jsx — top navigation, changes per user role
// Owner: Whole team (shared)
//
// The links come from routes.jsx: add `nav: 'Label'` to a route and it
// appears here for the roles allowed to open it.
// Design C: a centered top bar. Brand on the left, the links in a black pill
// in the exact centre of the screen, bell + you + log out on the right.
// A red pill slides under the active link. On smaller screens the links move
// to a second row (still centred) that scrolls sideways on phones.
// Look 'desk' (config/look.js): the same bar becomes a dark sidebar on the left, with the
// links listed under their group headings (the `group` of each route in routes.jsx). Students get no headings.
// The coordinator, who has the most links, gets headings that open and close (one open at a time),
// so the sidebar never needs scrolling; the group of the open page starts open.

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { navLinksFor } from '../routes';
import NotificationBell from './NotificationBell';
import Icon from './Icons';
import BrandLogo from './BrandLogo';
import { LOOK } from '../config/look';

const GROUP_ORDER = ['Overview', 'My studies', 'Payments', 'Students', 'Requests', 'Records', 'Setup'];
// A heading shown under another name for some roles: for the admin and the coordinator the "Students"
// group also holds non-student pages (advisors, group schedules), so it is called "Directory"
const GROUP_LABELS = { admin: { Students: 'Directory' }, coordinator: { Students: 'Directory' } };

// [[group, links], ...] in sidebar order. Students and the other looks get one plain
// list with no headings (a student's sidebar is short enough without them).
function groupLinks(links, role) {
  if (LOOK !== 'desk' || role === 'student') return [['', links]];
  const rank = (g) => (GROUP_ORDER.includes(g) ? GROUP_ORDER.indexOf(g) : GROUP_ORDER.length);
  const groups = [...new Set(links.map((l) => l.group ?? 'More'))].sort((a, b) => rank(a) - rank(b));
  return groups.map((g) => [GROUP_LABELS[role]?.[g] ?? g, links.filter((l) => (l.group ?? 'More') === g)]);
}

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
  const groups = groupLinks(links, user?.role);

  // Coordinator: each heading opens and closes its links (one group open at a time)
  const collapsible = LOOK === 'desk' && user?.role === 'coordinator';
  const activeGroup = groups.find(([, items]) => items.some((l) => pathname === l.path || pathname.startsWith(`${l.path}/`)))?.[0];
  const [openGroup, setOpenGroup] = useState(activeGroup ?? groups[0]?.[0]);
  useEffect(() => {
    if (activeGroup) setOpenGroup(activeGroup); // moving to another page opens its group
  }, [activeGroup]);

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
        <Link to="/home" className="navbar-brand" aria-label="GUC Portal home">
          <BrandLogo />
          <span className="brand-text">
            <b>Portal</b>
            <small>GUC</small>
          </span>
        </Link>

        <nav className="navbar-links" aria-label="Main" ref={linksRef}>
          {LOOK !== 'desk' && <span ref={indicatorRef} className="nav-indicator" aria-hidden="true" />}
          {groups.map(([group, items]) => {
            const open = !collapsible || openGroup === group;
            const listId = `nav-group-${(group || 'all').toLowerCase().replace(/\W+/g, '-')}`;
            return (
              <Fragment key={group || 'all'}>
                {group &&
                  (collapsible ? (
                    <button
                      type="button"
                      className="nav-group nav-group-toggle"
                      aria-expanded={open}
                      aria-controls={listId}
                      onClick={() => setOpenGroup(open ? null : group)}
                    >
                      {group}
                      <Icon name="chevron" />
                    </button>
                  ) : (
                    <span className="nav-group">{group}</span>
                  ))}
                <span id={listId} className="nav-group-links">
                  {items.map((link) => (
                    <NavLink key={link.path} to={link.path} className={open ? undefined : 'nav-collapsed'}>
                      {link.nav}
                    </NavLink>
                  ))}
                </span>
              </Fragment>
            );
          })}
        </nav>

        <div className="navbar-user">
          <NotificationBell />
          <Link to="/profile" className="user-chip" title="My profile">
            <span className="avatar" aria-hidden="true">{initials(user.fullName)}</span>
            <div className="user-text">
              <div className="user-name" title={user.fullName}>{user.fullName}</div>
              <div className="role">{roleLabel}</div>
            </div>
          </Link>
          <button type="button" className="icon-btn" onClick={handleLogout} aria-label="Log out" title="Log out">
            <Icon name="logout" />
          </button>
        </div>
      </div>
      <div className="crest-ribbon" aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
        <i />
        <i />
        <i />
      </div>
      <span ref={progressRef} className="scroll-progress" aria-hidden="true" />
    </header>
  );
}
