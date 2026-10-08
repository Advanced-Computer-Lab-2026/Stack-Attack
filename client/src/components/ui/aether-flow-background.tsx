import { useEffect, useRef } from 'react';

const COLORS = ['243, 22, 28', '243, 198, 47', '255, 94, 64'];

export default function AetherFlowBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !context) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer = { x: -1000, y: -1000, active: false };
    let frame = 0;
    let visible = true;
    let width = 0;
    let height = 0;
    let particles: Array<{ x: number; y: number; vx: number; vy: number; radius: number; color: string }> = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(68, Math.max(28, Math.round((width * height) / 24000)));
      particles = Array.from({ length: count }, (_, index) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.34,
        vy: (Math.random() - 0.5) * 0.34,
        radius: 0.8 + Math.random() * 1.7,
        color: COLORS[index % COLORS.length],
      }));
      if (reducedMotion) draw();
    };

    const draw = () => {
      context.fillStyle = '#171513';
      context.fillRect(0, 0, width, height);

      const glow = context.createRadialGradient(width * 0.76, height * 0.34, 0, width * 0.76, height * 0.34, Math.max(width, height) * 0.75);
      glow.addColorStop(0, 'rgba(115, 19, 20, 0.36)');
      glow.addColorStop(0.42, 'rgba(111, 65, 16, 0.19)');
      glow.addColorStop(1, 'rgba(23, 21, 19, 0)');
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);

      particles.forEach((particle, index) => {
        if (pointer.active && !reducedMotion) {
          const dx = pointer.x - particle.x;
          const dy = pointer.y - particle.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 170 && distance > 1) {
            const force = (1 - distance / 170) * 0.018;
            particle.vx += (dx / distance) * force;
            particle.vy += (dy / distance) * force;
          }
        }

        if (!reducedMotion) {
          particle.x += particle.vx;
          particle.y += particle.vy;
          particle.vx *= 0.998;
          particle.vy *= 0.998;
          if (particle.x < -12) particle.x = width + 12;
          if (particle.x > width + 12) particle.x = -12;
          if (particle.y < -12) particle.y = height + 12;
          if (particle.y > height + 12) particle.y = -12;
        }

        for (let otherIndex = index + 1; otherIndex < particles.length; otherIndex += 1) {
          const other = particles[otherIndex];
          const distance = Math.hypot(particle.x - other.x, particle.y - other.y);
          if (distance > 142) continue;
          const alpha = (1 - distance / 142) * 0.2;
          context.beginPath();
          context.moveTo(particle.x, particle.y);
          context.lineTo(other.x, other.y);
          context.strokeStyle = `rgba(${particle.color}, ${alpha})`;
          context.lineWidth = 0.7;
          context.stroke();
        }

        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(${particle.color}, 0.68)`;
        context.shadowColor = `rgba(${particle.color}, 0.72)`;
        context.shadowBlur = 9;
        context.fill();
        context.shadowBlur = 0;
      });
    };

    const loop = () => {
      draw();
      if (visible && !document.hidden && !reducedMotion) frame = requestAnimationFrame(loop);
    };
    const start = () => {
      if (reducedMotion) {
        draw();
      } else if (!frame && visible && !document.hidden) {
        frame = requestAnimationFrame(loop);
      }
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const onPointerMove = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
    };
    const onPointerLeave = () => { pointer.active = false; };
    const onVisibilityChange = () => (document.hidden ? stop() : start());

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    observer.observe(canvas);
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);
    resize();
    start();

    return () => {
      stop();
      observer.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="aether-flow-background" aria-hidden="true" />;
}
