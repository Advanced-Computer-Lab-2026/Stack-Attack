// ProfilePage.jsx — the logged-in user's own profile
// Owner: Member 2 — Login & Accounts
//
// Req 4: each role sees its own details (students also see their academic
// details, which only the administration can change).
// Req 15: an advising student sees their assigned advisor here.
// An advising student also sees their wallet balance, with a link to the transactions.
//
// Layout, two rows of two cards, the same for every user of a kind:
//  - students (normal and advising): photo | quick access, then academic details | my advisor
//    (advising) or my group (normal)
//  - staff (coordinator, advisor, admin): photo | account, then latest notifications | quick access
// QUICK_ACCESS lists the few pages each kind of user opens most.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { navLinksFor } from '../routes';
import Icon from '../components/Icons';
import { getMyAdvisor } from '../services/studentApi';
import { getMyWallet } from '../services/paymentApi';
import { getMySchedule } from '../services/scheduleApi';
import { getErrorMessage } from '../services/api';
import { capitalize, formatDate, statusBadgeClass, termLabel } from '../constants';
import { LatestNotifications } from '../components/home/shared';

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
  const [noAdvisor, setNoAdvisor] = useState(false); // 404 from /advisors/mine: none assigned yet
  const [wallet, setWallet] = useState(null); // { balance } for an advising student
  const isNormal = isStudent && !isAdvising;
  const [group, setGroup] = useState(null); // a normal student's schedule: { groupNumber, term } or { none: true }

  useEffect(() => {
    if (!isAdvising) return undefined;
    let cancelled = false;
    getMyAdvisor()
      .then((data) => !cancelled && setAdvisor(data.advisor))
      .catch((err) => {
        if (cancelled) return;
        if (err?.response?.status === 404) setNoAdvisor(true); // shown like 'My group': — and a 'Not assigned yet' tag
        else setAdvisorNote(getErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [isAdvising]);

  useEffect(() => {
    if (!isAdvising) return undefined;
    let cancelled = false;
    getMyWallet()
      .then((data) => !cancelled && setWallet(data))
      .catch(() => !cancelled && setWallet({ failed: true }));
    return () => {
      cancelled = true;
    };
  }, [isAdvising]);

  useEffect(() => {
    if (!isNormal) return undefined;
    let cancelled = false;
    getMySchedule()
      .then((data) => !cancelled && setGroup(data))
      .catch(() => !cancelled && setGroup({ none: true }));
    return () => {
      cancelled = true;
    };
  }, [isNormal]);

  const roleLabel = isStudent ? `${capitalize(user.studentType)} student` : capitalize(user.role);
  const wanted = QUICK_ACCESS[isStudent ? user.studentType : user.role] ?? [];
  const available = navLinksFor(user);
  const shortcuts = wanted.map((path) => available.find((l) => l.path === path)).filter(Boolean);

  const quickAccess = shortcuts.length > 0 && (
    <div className="card quick-access">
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
  );

  const profileCard = (
    <div className="card profile-card">
      <span className="avatar avatar-xl" aria-hidden="true">{initials(user.fullName)}</span>
      <div className="profile-info">
        <h1>{user.fullName}</h1>
        <span className="badge badge-primary">{roleLabel}</span>
        <p className="profile-email">{user.email}</p>
        {isAdvising && (
          <div className="profile-wallet">
            <span className="muted small">Wallet balance</span>
            <b>
              {wallet && !wallet.failed ? Number(wallet.balance).toLocaleString() : wallet?.failed ? '—' : '…'} <small>EGP</small>
            </b>
            <Link to="/wallet" className="small">See transactions</Link>
          </div>
        )}
      </div>
    </div>
  );

  // ---------- staff: coordinator, advisor, admin ----------
  if (!isStudent) {
    return (
      <>
        <div className="profile-top">
          {profileCard}
          <div className="card">
            <h2>Account</h2>
            <dl className="details account-details">
              <div><dt>Role</dt><dd>{roleLabel}</dd></div>
              <div><dt>GUC email</dt><dd>{user.email.replace('@', '@\u200b')}</dd></div>
              <div><dt>Account created</dt><dd>{user.memberSince ? formatDate(user.memberSince) : '—'}</dd></div>
            </dl>
          </div>
        </div>
        {/* notifications on the left grow on their own; quick access keeps its size */}
        <div className="profile-more">
          <LatestNotifications limit={4} />
          {quickAccess}
        </div>
      </>
    );
  }

  // ---------- students: normal and advising ----------
  return (
    <>
      <div className="profile-top">
        {profileCard}
        {quickAccess}
      </div>

      <div className="profile-more profile-more-even">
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

        {isAdvising ? (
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
            ) : noAdvisor ? (
              <dl className="details account-details">
                <div><dt>Advisor</dt><dd><span className="badge">Not assigned yet</span></dd></div>
                <div><dt>Email</dt><dd>—</dd></div>
              </dl>
            ) : (
              <p className="muted">{advisorNote || 'Loading…'}</p>
            )}
          </div>
        ) : (
          <div className="card">
            <div className="card-header">
              <h2>My group</h2>
              <Link to="/my-schedule" className="small">My schedule</Link>
            </div>
            <dl className="details account-details">
              <div>
                <dt>Group</dt>
                <dd>
                  {!group ? '…' : group.groupNumber ? `Group ${group.groupNumber}` : <span className="badge">Not assigned yet</span>}
                </dd>
              </div>
              <div><dt>Term</dt><dd>{group?.term ? termLabel(group.term) : '—'}</dd></div>
            </dl>
          </div>
        )}
      </div>
    </>
  );
}
