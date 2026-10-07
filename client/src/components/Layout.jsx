// Layout.jsx — sidebar + top bar + page + footer around every logged-in page
// Owner: Whole team (shared)
//
// Also:
//  - a "Skip to content" link for keyboard users
//  - each new page starts at the top and glides in
//  - a progress line under the top bar and a "back to top" button
//  - success / error messages a page shows are announced to screen readers
//    and scrolled into view if they appear off-screen

import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import Icon from './Icons';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useAnnouncedAlerts(rootRef) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const handle = (el) => {
      if (!el.matches?.('.alert') || el.dataset.announced) return;
      el.dataset.announced = '1';
      if (!el.hasAttribute('role')) el.setAttribute('role', el.classList.contains('alert-error') ? 'alert' : 'status');
      const box = el.getBoundingClientRect();
      if (box.top < 70 || box.bottom > window.innerHeight) {
        el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
    };
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((m) =>
        m.addedNodes.forEach((node) => {
          if (node.nodeType !== 1) return;
          handle(node);
          node.querySelectorAll?.('.alert').forEach(handle);
        })
      );
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [rootRef]);
}

export default function Layout() {
  const { pathname } = useLocation();
  const mainRef = useRef(null);
  const progressRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  const [showTop, setShowTop] = useState(false);

  useAnnouncedAlerts(mainRef);

  // each new page starts at the top
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  // progress line, top-bar shadow and the back-to-top button
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1) : 0})`;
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

  const backToTop = () => window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });

  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="aurora" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="app-column">
        <Navbar progressRef={progressRef} scrolled={scrolled} />
        <main id="main" className="app-main" ref={mainRef} tabIndex={-1}>
          <div key={pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
        <Footer />
      </div>
      <button
        type="button"
        className={`to-top${showTop ? ' show' : ''}`}
        onClick={backToTop}
        aria-label="Back to top"
        tabIndex={showTop ? 0 : -1}
      >
        <Icon name="up" />
      </button>
    </>
  );
}
