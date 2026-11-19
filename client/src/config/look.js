// look.js — which overall look the app uses
// Owner: Whole team (shared)
//
//   'desk'    → a dark sidebar on the left with the links grouped (Overview, Students,
//               Requests…), stone-grey pages, white cards, Schibsted Grotesk titles and
//               Public Sans text; GUC red for main actions, gold for the open page (in use)
//               Its styles are in styles/desk.css.
//   'paper'   → off-white pages and white cards; the GUC red / black / gold only
//               in the top bar, the navigation and the login header (used until Sprint 2)
//   'welcome' → light, like the welcome page: warm paper, soft red/gold light,
//               a floating white top bar, big serif titles (tried, not used)
//   'velaris' → the dark look: moving red/gold Velaris background behind every page (tried, not used)
//
// To try another look, change the word below. That's all.

export const LOOK = 'desk';

document.documentElement.dataset.look = LOOK;
