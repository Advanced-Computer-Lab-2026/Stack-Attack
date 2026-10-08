// BrandLogo.jsx — the GUC logo (transparent background)
// Owner: Whole team (shared)

export default function BrandLogo({ className = '' }) {
  return (
    <span className={`brand-logo ${className}`} aria-hidden="true">
      <img src="/guc-logo.png" alt="" width="40" height="40" />
    </span>
  );
}
