// PagePlaceholder.jsx — temporary content for pages nobody has built yet
// Owner: Whole team (shared)
//
// Delete the <PagePlaceholder /> from your page as soon as you start it.

export default function PagePlaceholder({ title, owner, requirements = [] }) {
  return (
    <>
      <div className="page-header">
        <div>
          <h1>{title}</h1>
          <p className="subtitle">Not built yet · {owner}</p>
        </div>
      </div>
      {requirements.length > 0 && (
        <div className="card">
          <h2>To do on this page</h2>
          <ul>
            {requirements.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
