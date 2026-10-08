// Button.jsx — the one button style used everywhere
// Owner: Whole team (shared)
//
//   <Button onClick={save}>Save</Button>
//   <Button variant="secondary" size="sm">Cancel</Button>
//   <Button variant="danger" loading={deleting}>Delete</Button>
//   <Button type="submit" loading={saving}>Create course</Button>
//
// variant: 'primary' (default) | 'secondary' | 'danger' | 'ghost'
//
// Design C: every main (primary) button is a red "liquid glass" button
// (components/ui/liquid-glass-button). The other variants stay plain.

import { LiquidButton } from '@/components/ui/liquid-glass-button';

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
  const content = (
    <>
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
    </>
  );

  if (variant === 'primary') {
    return (
      <LiquidButton
        type={type}
        variant="crest"
        size={size === 'sm' ? 'sm' : 'lg'}
        className={className}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...rest}
      >
        {content}
      </LiquidButton>
    );
  }

  const classes = ['btn', `btn-${variant}`, size === 'sm' ? 'btn-sm' : '', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={classes} disabled={disabled || loading} {...rest}>
      {content}
    </button>
  );
}
