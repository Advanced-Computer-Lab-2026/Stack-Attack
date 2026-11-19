// BackLink.jsx — the one "Back to …" link, always at the top left of a page, above its title
// Owner: Member 1 — Scrum & Integration (shared)
//
//   <BackLink to="/home">Back to home</BackLink>

import { Link } from 'react-router-dom';
import Icon from './Icons';

export default function BackLink({ to, children }) {
  return (
    <Link to={to} className="back-link">
      <Icon name="back" />
      {children}
    </Link>
  );
}
