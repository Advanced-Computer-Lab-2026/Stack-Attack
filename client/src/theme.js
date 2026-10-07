// theme.js — light / dark mode
// Owner: Whole team (shared)
//
// Light is the default. The choice is saved in this browser, and applied
// before React draws anything so the page never flashes the wrong colours.

const KEY = 'ui-theme';

export function getTheme() {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* private window: the choice just isn't remembered */
  }
  window.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
}

document.documentElement.dataset.theme = getTheme();
