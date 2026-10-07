// Button.jsx — the one button style used everywhere
// Owner: Whole team (shared)
//
//   <Button onClick={save}>Save</Button>
//   <Button variant="secondary" size="sm">Cancel</Button>
//   <Button variant="danger" loading={deleting}>Delete</Button>
//   <Button type="submit" loading={saving}>Create course</Button>
//
// variant: 'primary' (default) | 'secondary' | 'danger' | 'ghost'

export default function Button({
  children,
  variant = 'primary',
  size,
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  ...rest
}) {
  const classes = ['btn', `btn-${variant}`, size === 'sm' ? 'btn-sm' : '', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}
