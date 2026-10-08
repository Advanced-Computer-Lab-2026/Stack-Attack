// ProfilePage.jsx — the logged-in user's own profile
// Owner: Member 2 — Login & Accounts
//
// Req 4: each role sees its own details (students also see their academic
// details, which only the administration can change).
// Req 15: an advising student sees their assigned advisor here.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { navLinksFor } from '../routes';
import Icon from '../components/Icons';
import { getMyAdvisor } from '../services/studentApi';
import { getErrorMessage } from '../services/api';
import { capitalize } from '../constants';

const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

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
  const shortcuts = navLinksFor(user).filter((l) => !['/home', '/profile'].includes(l.path));

  return (
    <>
      <div className="card">
        <div className="profile-hero">
          <span className="avatar avatar-lg" aria-hidden="true">{initials(user.fullName)}</span>
          <div>
            <h1>{user.fullName}</h1>
            <div className="row">
              <span className="badge badge-primary">{roleLabel}</span>
              <span className="muted">{user.email}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="split">
        <div>
          <div className="card">
            <h2>Account</h2>
            <dl className="details">
              <div><dt>Full name</dt><dd>{user.fullName}</dd></div>
              <div><dt>GUC email</dt><dd>{user.email}</dd></div>
              <div><dt>Role</dt><dd>{roleLabel}</dd></div>
            </dl>
          </div>

          {isStudent && (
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
                  <dd><span className={`badge ${user.academicStanding === 'Probation' ? 'badge-warning' : 'badge-success'}`}>{user.academicStanding}</span></dd>
                </div>
                <div><dt>Schedule status</dt><dd>{user.scheduleStatus || '—'}</dd></div>
              </dl>
            </div>
          )}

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

        <div className="card">
          <h2>Quick access</h2>
          <div className="stack">
            {shortcuts.map((l) => (
              <Link key={l.path} to={l.path} className="shortcut">
                {l.nav}
                <Icon name="arrow" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
