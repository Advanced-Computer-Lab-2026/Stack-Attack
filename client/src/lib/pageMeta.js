// pageMeta.js — the browser-tab title and search description for every URL
// Owner: Whole team (shared)
//
// Titles come from the navbar labels in routes.jsx, so a new page gets a
// sensible title automatically. Pages without a navbar label are listed here.

import { matchPath } from 'react-router-dom';
import { appRoutes } from '../routes';

const APP = 'Stack Attack';
const DEFAULT_DESCRIPTION =
  'Stack Attack is the GUC schedule manager: timetables, advising, group swaps and course offerings for students, advisors, coordinators and admins.';

const EXTRA = {
  '/login': { title: 'Log in', description: 'Log in to Stack Attack with your GUC email to see your schedule and advising.' },
  '/forgot-password': { title: 'Reset your password', description: 'Reset your Stack Attack password with your GUC email.' },
  '/home': { title: 'Home', description: 'Your Stack Attack home: today at a glance and shortcuts to everything you can do.' },
  '/advising/students/:studentId': { title: 'Advising student' },
  '/advising/students/:studentId/history': { title: 'Academic history' },
  '/students/:id': { title: 'Student details' },
};

export function pageMetaFor(pathname) {
  const extraKey = Object.keys(EXTRA).find((p) => matchPath({ path: p, end: true }, pathname));
  const route = appRoutes.find((r) => matchPath({ path: r.path, end: true }, pathname));
  const title = (extraKey && EXTRA[extraKey].title) || route?.nav || (pathname === '/' ? 'Welcome' : 'Page not found');
  const description = (extraKey && EXTRA[extraKey].description) || (route?.nav ? `${route.nav} on ${APP}, the GUC schedule manager.` : DEFAULT_DESCRIPTION);
  return { title: `${title} · ${APP}`, description };
}

export function applyPageMeta(pathname) {
  const { title, description } = pageMetaFor(pathname);
  document.title = title;
  let tag = document.querySelector('meta[name="description"]');
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute('name', 'description');
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', description);
}
