// AuthShell.jsx — the frame around the login and reset-password pages
// Owner: Member 2 — Login & Accounts
//
// Design C: a black crest panel on the left (hidden on phones) with the
// moving Velaris background in GUC colours, and the form card on the right.

import BrandLogo from './BrandLogo';
import Velaris from '@/components/ui/velaris';

// a little week of slots: r = red class, g = gold class, blank = free
const WEEK = ['r', '', 'g', 'r', '', '', '', 'r', '', 'g', 'r', '', 'g', '', 'r', '', '', 'r', '', 'r', '', '', 'g', ''];

export default function AuthShell({ children }) {
  return (
    <div className="auth-shell">
      <div className="paper" aria-hidden="true" />
      <aside className="auth-side">
        <Velaris className="velaris-layer" speed={1.4} grain={0.3} />
        <div className="auth-brand">
          <BrandLogo />
          <span className="brand-text">
            <b>Stack Attack</b>
            <small>GUC</small>
          </span>
        </div>
        <div>
          <div className="auth-week" aria-hidden="true">
            {WEEK.map((c, i) => (
              <span key={i} className={c} />
            ))}
          </div>
          <h2 style={{ marginTop: 'var(--space-6)' }}>
            Your week, <em>sorted</em> before it starts.
          </h2>
          <p>Schedules, advising and swaps for every GUC student, advisor, coordinator and admin, in one place.</p>
        </div>
        <div className="auth-roles" aria-label="Who uses Stack Attack">
          <span>Students</span>
          <span>Advisors</span>
          <span>Coordinators</span>
          <span>Admins</span>
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-brand">
            <BrandLogo />
            <span className="brand-text">
              <b>Stack Attack</b>
              <small>GUC</small>
            </span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
