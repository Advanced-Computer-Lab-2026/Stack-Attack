// LiveBackground.jsx — the slow, living colour field behind every page
// Owner: Whole team (shared)
//
// One WebGL canvas (components/ui/animated-gradient) fixed behind the whole app,
// login included. Kept deliberately calm so text on top stays readable:
//  - light: mostly light blue (two blues) with a touch of soft velvet (light enough
//    that page text stays above 4.5:1); dark: navy with velvet and deep blue tints
//  - very slow (speed 3 of 100) and rendered at half resolution, which a soft
//    gradient doesn't need more than, to spare laptop and phone batteries
//  - stands still for people who ask their system for reduced motion
//  - if WebGL isn't available, the static colour band in theme.css (.aurora) shows instead

import { useEffect, useMemo, useState } from 'react';
import AnimatedGradient from '@/components/ui/animated-gradient';
import { getTheme } from '../theme';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function LiveBackground() {
  const [theme, setThemeState] = useState(getTheme);
  const [still, setStill] = useState(reducedMotion);

  useEffect(() => {
    const onTheme = (e) => setThemeState(e.detail);
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = () => setStill(mq.matches);
    window.addEventListener('themechange', onTheme);
    mq.addEventListener('change', onMotion);
    return () => {
      window.removeEventListener('themechange', onTheme);
      mq.removeEventListener('change', onMotion);
    };
  }, []);

  const config = useMemo(
    () => ({
      preset: 'custom',
      ...(theme === 'dark'
        ? { color1: '#0f1726', color2: '#3b1424', color3: '#15305a' }
        : { color1: '#b8d3f2', color2: '#d9b8c6', color3: '#a9c8ee' }),
      rotation: -20,
      proportion: 48,
      scale: 0.55,
      speed: still ? 0 : 3,
      distortion: 8,
      swirl: 55,
      swirlIterations: 6,
      softness: 100,
      shape: 'Checks',
      shapeSize: 28,
    }),
    [theme, still]
  );

  return (
    <div aria-hidden="true">
      <div className="aurora">
        <span />
      </div>
      <AnimatedGradient config={config} className="live-bg" maxPixelRatio={0.5} />
    </div>
  );
}
