// usePress3D.js — boxes tilt in 3D toward your finger / mouse while pressed
// Owner: Whole team (shared)
//
// Used by the home screen. Press any box (card, stat tile, calendar…) and it
// tips toward the point you pressed, with a soft light following the pointer;
// let go and it springs back flat. Purpose: feedback that the box was hit.
//  - press-in is fast (140ms) so it answers immediately; release settles
//    in 450ms on a strong ease-out
//  - only transform + a light layer animate (no layout work)
//  - links and buttons inside the boxes still work as normal
//  - people who ask their system for reduced motion get a tiny press-in
//    instead of the tilt (styles in theme.css: .press3d)

import { useEffect } from 'react';

const BOXES = '.stat, .card, .bento > *';
const MAX_TILT = 7; // degrees

export default function usePress3D() {
  useEffect(() => {
    document.body.classList.add('home-3d');
    let active = null;

    const release = () => {
      if (!active) return;
      active.classList.remove('is-pressed');
      active = null;
    };

    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      const box = e.target.closest?.(BOXES);
      if (!box || !box.closest('.app-main')) return;
      const r = box.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width; // 0 → 1
      const y = (e.clientY - r.top) / r.height;
      box.style.setProperty('--ry', `${(x - 0.5) * 2 * MAX_TILT}deg`);
      box.style.setProperty('--rx', `${(0.5 - y) * 2 * MAX_TILT}deg`);
      box.style.setProperty('--px', `${x * 100}%`);
      box.style.setProperty('--py', `${y * 100}%`);
      box.classList.add('press3d', 'is-pressed');
      active = box;
    };

    document.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      release();
      document.body.classList.remove('home-3d');
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, []);
}
