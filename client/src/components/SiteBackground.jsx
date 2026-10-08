// SiteBackground.jsx — the moving background behind every page (not the login pages)
// Owner: Whole team (shared)
//
// Aether Flow particles (components/ui/aether-flow-hero): beige in light mode,
// space grey in dark mode, switching with the moon / sun button.

import { useEffect, useState } from 'react';
import AetherFlowBackground from '@/components/ui/aether-flow-hero';
import { getTheme } from '../theme';

export default function SiteBackground() {
  const [theme, setTheme] = useState(getTheme);

  useEffect(() => {
    const onTheme = (e) => setTheme(e.detail === 'dark' ? 'dark' : 'light');
    window.addEventListener('themechange', onTheme);
    return () => window.removeEventListener('themechange', onTheme);
  }, []);

  return <AetherFlowBackground theme={theme} className="site-aether" />;
}
