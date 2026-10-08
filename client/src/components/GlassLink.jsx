// GlassLink.jsx — a page link that looks like the main liquid glass button
// Owner: Whole team (shared)
//
//   <GlassLink to="/my-schedule">My schedule</GlassLink>
//   <GlassLink to="/preferences" tone="ink">My preferences</GlassLink>   // on red backgrounds

import { Link } from 'react-router-dom';
import { LiquidButton } from '@/components/ui/liquid-glass-button';
import Icon from './Icons';

export default function GlassLink({ to, tone = 'crest', size = 'xl', children }) {
  return (
    <LiquidButton asChild variant={tone} size={size}>
      <Link to={to}>
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
          <Icon name="arrow" />
        </span>
      </Link>
    </LiquidButton>
  );
}
