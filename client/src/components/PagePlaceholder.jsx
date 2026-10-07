// PagePlaceholder.jsx — friendly "coming soon" state for pages not built yet
// Owner: Whole team (shared)
//
// Delete the <PagePlaceholder /> from your page as soon as you start it.
// Users only see a short "on the way" message. The owner and the to-do list
// are shown to the team in development only (npm run dev), never in a build.

// a little timetable: filled slots and one empty slot waiting to be built
const WEEK = ['on', '', 'on', '', 'on', '', 'on', 'next', 'on', '', 'on', '', '', 'on', ''];

export default function PagePlaceholder({ title, owner, requirements = [] }) {
  return (
    <>
      <div className="page-header">
        <div>
          <h1>{title}</h1>
          <p className="subtitle">This part of the system is still being built.</p>
        </div>
      </div>
      <div className="card">
        <div className="soon">
          <div className="soon-week" aria-hidden="true">
            {WEEK.map((cell, i) => (
              <i key={i} className={cell || undefined} />
            ))}
          </div>
          <div>
            <h2>Coming soon</h2>
            <p>{title} is on its way. Check back after the next update.</p>
          </div>
        </div>

        {import.meta.env.DEV && requirements.length > 0 && (
          <details className="dev-notes">
            <summary>Team notes (only visible in development) · {owner}</summary>
            <ul>
              {requirements.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}
