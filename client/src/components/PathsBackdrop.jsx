// PathsBackdrop.jsx — the slowly flowing lines behind every page
// Owner: Whole team (shared)
//
// Uses FloatingPaths from components/ui/background-paths (shadcn / 21st.dev).
// Fixed behind the content, tinted with our palette in CSS (.paths-backdrop),
// and left out entirely for people who ask their system for reduced motion.

import { useReducedMotion } from 'framer-motion';
import { FloatingPaths } from '@/components/ui/background-paths';

export default function PathsBackdrop() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <div className="paths-backdrop" aria-hidden="true">
      <FloatingPaths position={1} />
      <FloatingPaths position={-1} />
    </div>
  );
}
