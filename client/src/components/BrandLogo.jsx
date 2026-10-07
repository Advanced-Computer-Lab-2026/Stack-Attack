// BrandLogo.jsx — the GUC logo, with a dark-mode copy (black stroke turned cream)
// Owner: Whole team (shared)

export default function BrandLogo({ className = '' }) {
  return (
    <span className={`brand-logo ${className}`} aria-hidden="true">
      <img src="/guc-logo.png" alt="" className="logo-light" width="36" height="36" />
      <img src="/guc-logo-dark.png" alt="" className="logo-dark" width="36" height="36" />
    </span>
  );
}
