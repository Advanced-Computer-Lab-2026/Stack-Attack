// IconButton.jsx — a small icon-only button for row actions (edit, delete)
// Owner: Member 1 — Scrum & Integration (shared)
//
//   <IconButton icon="edit" label="Edit CSEN 102" onClick={...} />
//   <IconButton icon="trash" label="Delete CSEN 102" tone="danger" onClick={...} />
//   <IconButton icon="close" label="Close" onClick={...} />   (closes a details panel)
//
// `label` is read out by screen readers and shown as a tooltip, since there is no visible text.

import Icon from './Icons';

export default function IconButton({ icon, label, tone, className = '', ...rest }) {
  return (
    <button type="button" className={`icon-action${tone === 'danger' ? ' danger' : ''}${className ? ` ${className}` : ''}`} aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={18} />
    </button>
  );
}
