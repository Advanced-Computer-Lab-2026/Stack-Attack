// AuthShell.jsx — the frame around the login and reset-password pages
// Owner: Member 2 — Login & Accounts
//
// Design C: the moving Velaris background (GUC red / gold / black) fills the
// whole screen. The welcome text sits on the left (hidden on phones) and the
// form is a transparent glass card on the right.

import BrandLogo from './BrandLogo';
import Velaris from '@/components/ui/velaris';

// a little week of slots: r = red class, g = gold class, blank = free
const WEEK = ['r', '', 'g', 'r', '', '', '', 'r', '', 'g', 'r', '', 'g', '', 'r', '', '', 'r', '', 'r', '', '', 'g', ''];

function Brand() {
  return (
    <div className="auth-brand">
      <BrandLogo />
      <span className="brand-text">
        <b>Portal</b>
        <small>GUC</small>
      </span>
    </div>
  );
}

export default function AuthShell({ children }) {
  return (
    <div className="auth-shell">
      <Velaris className="auth-velaris" speed={1.2} grain={0.3} maxDpr={1} />
      <aside className="auth-side">
        <Brand />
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
        <div className="auth-roles" aria-label="Who uses the portal">
          <span>Students</span>
          <span>Advisors</span>
          <span>Coordinators</span>
          <span>Admins</span>
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-card">
          <Brand />
          {children}
        </div>
      </main>
    </div>
  );
}
