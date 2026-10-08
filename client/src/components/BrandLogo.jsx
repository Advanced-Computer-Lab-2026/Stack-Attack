// BrandLogo.jsx — the GUC logo on a transparent background
// Owner: Whole team (shared)
//
// Two copies of the same logo: the original (black stroke) for light
// backgrounds, and one with the black stroke turned cream for dark ones.
// theme.css shows the right one (.logo-ink / .logo-light).

export default function BrandLogo({ className = '' }) {
  return (
    <span className={`brand-logo ${className}`} aria-hidden="true">
      <img src="/guc-logo.png" alt="" width="40" height="40" className="logo-ink" />
      <img src="/guc-logo-light.png" alt="" width="40" height="40" className="logo-light" />
    </span>
  );
}
