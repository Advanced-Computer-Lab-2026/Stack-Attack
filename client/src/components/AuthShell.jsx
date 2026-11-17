// AuthShell.jsx — the frame around the login and reset-password pages
// Owner: Member 2 — Login & Accounts
//
// Paper look (config/look.js = 'paper'): a black top bar with the logo and the
// crest ribbon (red / black / gold), then off-white paper with the welcome text
// on the left (hidden on phones) and a white form card on the right.
// Velaris look: the moving red / gold / black background fills the screen and
// the form is a glass card.

import BrandLogo from './BrandLogo';
import Velaris from '@/components/ui/velaris';
import { LOOK } from '../config/look';

// a little week of slots: r = dark class, g = light class, blank = free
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

function Intro() {
  return (
    <>
      <div className="auth-week" aria-hidden="true">
        {WEEK.map((c, i) => (
          <span key={i} className={c} />
        ))}
      </div>
      <h2 style={{ marginTop: 'var(--space-6)' }}>
        Your week, <em>sorted</em> before it starts.
      </h2>
      <p>Schedules, advising and swaps for every GUC student, advisor, coordinator and admin, in one place.</p>
    </>
  );
}

function Roles() {
  return (
    <div className="auth-roles" aria-label="Who uses the portal">
      <span>Students</span>
      <span>Advisors</span>
      <span>Coordinators</span>
      <span>Admins</span>
    </div>
  );
}

export default function AuthShell({ children }) {
  if (LOOK === 'velaris') {
    return (
      <div className="auth-shell">
        <Velaris className="auth-velaris" speed={1.2} grain={0.3} maxDpr={1} />
        <aside className="auth-side">
          <Brand />
          <div>
            <Intro />
          </div>
          <Roles />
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

  return (
    <div className="auth-page">
      <header className="auth-top">
        <div className="auth-top-inner">
          <Brand />
          <span className="auth-top-note">German University in Cairo · Schedules &amp; advising</span>
        </div>
        <div className="crest-ribbon" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </header>
      <main className="auth-body">
        <section className="auth-intro">
          <Intro />
          <Roles />
        </section>
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
