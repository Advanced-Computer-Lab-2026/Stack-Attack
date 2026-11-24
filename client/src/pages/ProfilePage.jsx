// ProfilePage.jsx — the logged-in user's own profile
// Owner: Member 2 — Login & Accounts
//
// Req 4: each role sees its own details (students also see their academic
// details, which only the administration can change).
// Req 15: an advising student sees their assigned advisor here.
//
// Layout: two cards side by side (the photo with the name, role and email; and quick
// access to the pages this role uses most, QUICK_ACCESS), then any cards the role has
// on top of that underneath (a student's academic details, an advising student's advisor).

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { navLinksFor } from '../routes';
import Icon from '../components/Icons';
import { getMyAdvisor } from '../services/studentApi';
import { getErrorMessage } from '../services/api';
import { capitalize, statusBadgeClass } from '../constants';

const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

// The few pages each role uses most; the sidebar has the rest
const QUICK_ACCESS = {
  coordinator: ['/dashboard', '/advising', '/students', '/graduation'],
  advisor: ['/advising', '/requests', '/graduation'],
  admin: ['/students', '/catalogue', '/offerings', '/financial-records'],
  advising: ['/my-schedule', '/preferences', '/my-extra-hours', '/my-graduation-plan'],
  normal: ['/my-schedule', '/swaps'],
};

export default function ProfilePage() {
  const { user } = useAuth();
  const isStudent = user.role === 'student';
  const isAdvising = isStudent && user.studentType === 'advising';
  const [advisor, setAdvisor] = useState(null);
  const [advisorNote, setAdvisorNote] = useState('');

  useEffect(() => {
    if (!isAdvising) return undefined;
    let cancelled = false;
    getMyAdvisor()
      .then((data) => !cancelled && setAdvisor(data.advisor))
      .catch((err) => !cancelled && setAdvisorNote(getErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [isAdvising]);

  const roleLabel = isStudent ? `${capitalize(user.studentType)} student` : capitalize(user.role);
  const wanted = QUICK_ACCESS[isStudent ? user.studentType : user.role] ?? [];
  const available = navLinksFor(user);
  const shortcuts = wanted.map((path) => available.find((l) => l.path === path)).filter(Boolean);

  return (
    <>
      <div className="profile-top">
        <div className="card profile-card">
          <span className="avatar avatar-xl" aria-hidden="true">{initials(user.fullName)}</span>
          <div className="profile-info">
            <h1>{user.fullName}</h1>
            <span className="badge badge-primary">{roleLabel}</span>
            <p className="profile-email">{user.email}</p>
          </div>
        </div>

        {shortcuts.length > 0 && (
          <div className="card">
            <h2>Quick access</h2>
            <div className="shortcuts">
              {shortcuts.map((l) => (
                <Link key={l.path} to={l.path} className="shortcut">
                  {l.nav}
                  <Icon name="arrow" />
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {isStudent && (
        <div className={isAdvising ? 'profile-more' : undefined}>
          <div className="card">
            <div className="card-header">
              <h2>Academic details</h2>
              <span className="muted small">Only the administration can change these</span>
            </div>
            <dl className="details">
              <div><dt>Student ID</dt><dd>{user.studentId}</dd></div>
              <div><dt>Major</dt><dd>{user.major}</dd></div>
              <div><dt>Current semester</dt><dd>{user.currentSemester}</dd></div>
              <div>
                <dt>Academic standing</dt>
                <dd><span className={`badge ${statusBadgeClass(user.academicStanding)}`}>{user.academicStanding}</span></dd>
              </div>
              <div><dt>Schedule status</dt><dd>{user.scheduleStatus || '—'}</dd></div>
            </dl>
          </div>

          {isAdvising && (
            <div className="card">
              <h2>My advisor</h2>
              {advisor ? (
                <div className="row">
                  <span className="avatar" aria-hidden="true">{initials(advisor.fullName)}</span>
                  <div>
                    <strong>{advisor.fullName}</strong>
                    <div>
                      <a href={`mailto:${advisor.email}`}>{advisor.email}</a>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="muted">{advisorNote || 'Loading…'}</p>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
