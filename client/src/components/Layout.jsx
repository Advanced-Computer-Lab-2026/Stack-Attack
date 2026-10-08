// Layout.jsx — navbar + page container around every logged-in page
// Owner: Whole team (shared)
//
// Also runs the page motion:
//  - each page glides in when it opens
//  - cards and table rows further down appear as you scroll to them
//  - a progress line in the navbar and a "back to top" button
// Anything already on screen is never hidden, and people who ask their system
// for reduced motion get no scroll effects at all.

import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Velaris from '@/components/ui/velaris';
import WelcomeBackdrop from './WelcomeBackdrop';
import { LOOK } from '../config/look';

const REVEAL_TARGETS = '.card, .stat, .table tbody tr, .grid-2 > *, .grid-3 > *, .bento > *';
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useScrollReveal(rootRef, routeKey) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !('IntersectionObserver' in window) || prefersReducedMotion()) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          el.classList.add('revealed');
          observer.unobserve(el);
          setTimeout(() => {
            el.style.transitionDelay = ''; // keep later hover effects instant
          }, 900);
        });
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
    );

    const tag = () => {
      let rowIndex = 0;
      root.querySelectorAll(REVEAL_TARGETS).forEach((el) => {
        if (el.dataset.reveal) return;
        el.dataset.reveal = '1';
        if (el.getBoundingClientRect().top < window.innerHeight * 0.95) return; // already on screen
        const isRow = el.tagName === 'TR';
        el.classList.add(isRow ? 'reveal-row' : 'reveal');
        el.style.transitionDelay = isRow ? `${(rowIndex++ % 6) * 45}ms` : '0ms';
        observer.observe(el);
      });
    };

    tag();
    const mutations = new MutationObserver(tag); // pages load their data after mounting
    mutations.observe(root, { childList: true, subtree: true });
    return () => {
      mutations.disconnect();
      observer.disconnect();
      // anything still waiting would stay hidden for good: show it again
      // (React's StrictMode runs this effect twice in development)
      root.querySelectorAll('[data-reveal]').forEach((el) => {
        if (el.classList.contains('revealed')) return;
        delete el.dataset.reveal;
        el.classList.remove('reveal', 'reveal-row');
        el.style.transitionDelay = '';
      });
    };
  }, [rootRef, routeKey]);
}

export default function Layout() {
  const { pathname } = useLocation();
  const mainRef = useRef(null);
  const progressRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  const [showTop, setShowTop] = useState(false);

  useScrollReveal(mainRef, pathname);

  // each new page starts at the top
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  // progress line, navbar shadow and the back-to-top button
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1) : 0})`;
      }
      setScrolled(y > 4);
      setShowTop(y > 500);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [pathname]);

  const backToTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  return (
    <>
      {LOOK === 'velaris' ? (
        <Velaris className="app-velaris" speed={0.9} grain={0.25} maxDpr={1} />
      ) : (
        <WelcomeBackdrop />
      )}
      <Navbar progressRef={progressRef} scrolled={scrolled} />
      <main className="app-main" ref={mainRef}>
        <div key={pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
      <button
        type="button"
        className={`to-top${showTop ? ' show' : ''}`}
        onClick={backToTop}
        aria-label="Back to top"
        tabIndex={showTop ? 0 : -1}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      </button>
    </>
  );
}
