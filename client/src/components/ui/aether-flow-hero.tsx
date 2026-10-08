// aether-flow-hero.tsx — flowing, connected light particles (21st.dev "Aether Flow Hero" by dhileepkumargm)
// Owner: Whole team (shared)
//
// Used as the moving background behind every page (components/SiteBackground.jsx).
// Changes for Stack Attack:
//  - background only: the demo's headline / button are left out (pages sit on top)
//  - our colours: warm beige with crimson + gold particles in light mode,
//    space grey lit by crimson / violet / teal glows with matching particles in
//    dark mode (follows the theme toggle)
//  - lines only join particles closer than 140px, and the particle count is
//    capped, so it stays smooth (the original compared every pair at long range)
//  - fixed the original's line opacity (it could go negative) and sharp on
//    retina screens
//  - pauses when the tab is hidden; one still frame for people who ask their
//    system for reduced motion
//  - particles still drift away from the mouse, like the original
//
//   <AetherFlowBackground theme="light" />

import * as React from 'react';
import { cn } from '@/lib/utils';

type Theme = 'light' | 'dark';

type Glow = { x: number; y: number; r: number; color: string };

const PALETTES: Record<Theme, { bg: string; glows?: Glow[]; dots: string[]; line: string; lineNear: string }> = {
  light: {
    bg: '#efe6d6',
    dots: ['193, 18, 31', '226, 178, 60', '91, 42, 158'],
    line: '47, 49, 54',
    lineNear: '193, 18, 31',
  },
  // space grey lit by soft crimson, violet and teal light (x / y / r are fractions of the screen)
  dark: {
    bg: '#25272c',
    glows: [
      { x: 0.08, y: 0.0, r: 0.75, color: 'rgba(193, 18, 31, 0.32)' },
      { x: 0.95, y: 0.18, r: 0.7, color: 'rgba(124, 77, 255, 0.28)' },
      { x: 0.55, y: 1.05, r: 0.8, color: 'rgba(32, 178, 170, 0.22)' },
      { x: 0.35, y: 0.55, r: 0.45, color: 'rgba(226, 178, 60, 0.08)' },
    ],
    dots: ['255, 107, 122', '177, 140, 255', '79, 209, 197', '226, 178, 60'],
    line: '177, 140, 255',
    lineNear: '255, 107, 122',
  },
};

const LINK_DISTANCE = 140;
const MOUSE_RADIUS = 180;

type Particle = { x: number; y: number; vx: number; vy: number; size: number; color: string };

export function AetherFlowBackground({ theme = 'light', className }: { theme?: Theme; className?: string }) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;

    const palette = PALETTES[theme];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mouse = { x: -9999, y: -9999 };
    let particles: Particle[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let backdrop: HTMLCanvasElement | null = null; // background + glows, drawn once per resize

    const init = () => {
      const count = Math.min(110, Math.max(30, Math.round((width * height) / 14000)));
      particles = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.random() * 0.4 - 0.2,
        vy: Math.random() * 0.4 - 0.2,
        size: Math.random() * 1.8 + 1,
        color: palette.dots[i % palette.dots.length],
      }));
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      backdrop = document.createElement('canvas');
      backdrop.width = width;
      backdrop.height = height;
      const b = backdrop.getContext('2d');
      if (b) {
        b.fillStyle = palette.bg;
        b.fillRect(0, 0, width, height);
        const size = Math.max(width, height);
        for (const g of palette.glows ?? []) {
          const grad = b.createRadialGradient(g.x * width, g.y * height, 0, g.x * width, g.y * height, g.r * size);
          grad.addColorStop(0, g.color);
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          b.fillStyle = grad;
          b.fillRect(0, 0, width, height);
        }
      }
      init();
      if (still) draw();
    };

    const draw = () => {
      if (backdrop) ctx.drawImage(backdrop, 0, 0, width, height);
      else {
        ctx.fillStyle = palette.bg;
        ctx.fillRect(0, 0, width, height);
      }

      for (const p of particles) {
        if (!still) {
          // drift away from the mouse
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < MOUSE_RADIUS && dist > 0.01) {
            const force = (MOUSE_RADIUS - dist) / MOUSE_RADIUS;
            p.x -= (dx / dist) * force * 3;
            p.y -= (dy / dist) * force * 3;
          }
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > width) p.vx = -p.vx;
          if (p.y < 0 || p.y > height) p.vy = -p.vy;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.color}, 0.75)`;
        ctx.fill();
      }

      ctx.lineWidth = 1;
      for (let a = 0; a < particles.length; a += 1) {
        for (let b = a + 1; b < particles.length; b += 1) {
          const pa = particles[a];
          const pb = particles[b];
          const dist = Math.hypot(pa.x - pb.x, pa.y - pb.y);
          if (dist > LINK_DISTANCE) continue;
          const alpha = (1 - dist / LINK_DISTANCE) * 0.35;
          const nearMouse = Math.hypot(pa.x - mouse.x, pa.y - mouse.y) < MOUSE_RADIUS;
          ctx.strokeStyle = `rgba(${nearMouse ? palette.lineNear : palette.line}, ${nearMouse ? alpha * 1.6 : alpha})`;
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.stroke();
        }
      }
    };

    const loop = () => {
      draw();
      frame = requestAnimationFrame(loop);
    };
    const start = () => {
      if (still) return draw();
      if (!frame && !document.hidden) frame = requestAnimationFrame(loop);
      return undefined;
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    resize();
    start();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [theme]);

  return <canvas ref={canvasRef} aria-hidden="true" className={cn('pointer-events-none', className)} />;
}

export default AetherFlowBackground;
