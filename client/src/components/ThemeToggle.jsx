// ThemeToggle.jsx — sun / moon button that switches light and dark mode
// Owner: Whole team (shared)

import { useEffect, useState } from 'react';
import { getTheme, setTheme } from '../theme';
import Icon from './Icons';

export default function ThemeToggle({ className = '' }) {
  const [theme, setLocal] = useState(getTheme);

  useEffect(() => {
    const onChange = (e) => setLocal(e.detail);
    window.addEventListener('themechange', onChange);
    return () => window.removeEventListener('themechange', onChange);
  }, []);

  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      className={`icon-btn theme-toggle ${className}`}
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  );
}
