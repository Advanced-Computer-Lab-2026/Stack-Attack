// constants.js — the same fixed lists the server uses (server/utils/constants.js)
// Owner: Whole team (shared). Keep the two files in sync.

export const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
export const SLOT_TIMES = [
  { slot: 1, startTime: '08:15', endTime: '09:45' },
  { slot: 2, startTime: '10:00', endTime: '11:30' },
  { slot: 3, startTime: '11:45', endTime: '13:15' },
  { slot: 4, startTime: '13:45', endTime: '15:15' },
  { slot: 5, startTime: '15:45', endTime: '17:15' },
];
export const MAJORS = ['CSEN', 'DMET'];
export const SLOT_TYPES = ['lecture', 'tutorial', 'lab'];
export const TERM_SEASONS = ['Winter', 'Spring', 'Summer'];
export const COURSE_TYPES = ['core', 'elective', 'huma'];
export const OFFERING_SEASONS = ['Winter', 'Spring', 'Summer', 'Any'];
export const STANDINGS = ['Good Standing', 'Probation'];

// JavaScript's getDay(): 0 = Sunday ... 6 = Saturday. Friday has no classes at the GUC.
export const todayName = () =>
  ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()];

export const termLabel = (term) => (term ? `${term.season} ${term.academicYear}` : '');
export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const capitalize = (text = '') => text.charAt(0).toUpperCase() + text.slice(1);
