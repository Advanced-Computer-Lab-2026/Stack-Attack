// AuthLayout.jsx — the frame around the login and reset-password pages
// Owner: Member 2 — Login & Accounts
//
// The login pages have their OWN fixed theme (styles/auth-theme.css): a space-grey
// panel on the left and warm beige on the right. They look the same whether the
// app is in light or dark mode, and the moving app background is not shown here.

import '../styles/auth-theme.css';

export default function AuthLayout({ children }) {
  return (
    <div className="auth-theme">
      <aside className="auth-panel" aria-hidden="true">
        <div className="auth-panel-brand">
          <img src="/guc-logo.png" alt="" width="40" height="40" />
          <span>Stack Attack</span>
        </div>
        <div className="auth-panel-copy">
          <div className="auth-panel-week">
            {['r', '', 'g', 'r', '', '', '', 'r', '', 'g', 'r', '', 'g', '', 'r', '', '', 'r'].map((c, i) => (
              <i key={i} className={c} />
            ))}
          </div>
          <h2>
            Your GUC week,
            <br />
            <em>in one place.</em>
          </h2>
          <p>Schedules, advising and group swaps for students, advisors, coordinators and admins.</p>
        </div>
        <small>German University in Cairo</small>
      </aside>
      <main className="auth-side-form">{children}</main>
    </div>
  );
}
