// AuthShell.jsx — the frame around the login and reset-password pages
// Owner: Member 2 — Login & Accounts

import ThemeToggle from './ThemeToggle';
import BrandLogo from './BrandLogo';
import PathsBackdrop from './PathsBackdrop';

export default function AuthShell({ children }) {
  return (
    <>
      <div className="aurora" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <PathsBackdrop />
      <ThemeToggle className="auth-theme" />
      <main className="auth-shell">
        <div className="auth-card">
          <div className="auth-brand">
            <BrandLogo />
            Stack Attack
          </div>
          {children}
        </div>
      </main>
    </>
  );
}
