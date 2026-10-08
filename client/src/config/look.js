// look.js — which overall look the app uses
// Owner: Whole team (shared)
//
//   'welcome' → light, like the welcome page: warm paper, soft red/gold light,
//               a floating white top bar, big serif titles (tried, not used)
//   'velaris' → the dark look: moving red/gold Velaris background behind every page (in use)
//
// To try the light look again, change the word below to 'welcome'. That's all.

export const LOOK = 'velaris';

document.documentElement.dataset.look = LOOK;
