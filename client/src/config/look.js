// look.js — which overall look the app uses
// Owner: Whole team (shared)
//
//   'paper'   → off-white pages and white cards; the GUC red / black / gold only
//               in the top bar, the navigation and the login header (in use)
//   'welcome' → light, like the welcome page: warm paper, soft red/gold light,
//               a floating white top bar, big serif titles (tried, not used)
//   'velaris' → the dark look: moving red/gold Velaris background behind every page (tried, not used)
//
// To try another look, change the word below. That's all.

export const LOOK = 'paper';

document.documentElement.dataset.look = LOOK;
