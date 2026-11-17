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

// Req 64: valid reasons for removing a mandatory course (server/utils/constants.js REMOVAL_REASONS)
export const REMOVAL_REASONS = [
  { value: 'First makeup eligible', hint: 'Marked mandatory by mistake: the first makeup of this course was not used' },
  { value: 'Second makeup eligible', hint: 'Only when the student has one or two failed courses' },
  { value: 'Completed more than 157 hours', hint: 'Deferral: the student completed more than 157 credit hours' },
  { value: 'Restricted CS/Math/Physics pair', hint: 'Deferral: a restricted CS / Math / Physics pair in the planned schedule' },
];

// Status colours, the same everywhere in the app.
// <span className={`badge ${statusBadgeClass(row.status)}`}>{row.status}</span>
//   red    = it failed or was refused      green  = done / approved / passed
//   yellow = waiting for someone           blue   = in progress / submitted
//   orange = needs attention later         purple = draft / refunded
//   teal   = ready for the next step       grey   = not started / withdrawn
const STATUS_TONES = {
  failed: 'danger', rejected: 'danger', cancelled: 'danger', deactivated: 'danger', inactive: 'danger',
  expired: 'danger', 'swap expired': 'danger', full: 'danger', 'not eligible': 'danger',

  passed: 'success', approved: 'success', accepted: 'success', completed: 'success', 'swap completed': 'success',
  paid: 'success', processed: 'success', published: 'success', active: 'success', 'active account': 'success',
  'good standing': 'success', eligible: 'success', connected: 'success', available: 'success',

  pending: 'warning', 'pending approval': 'warning', 'change request pending': 'warning', open: 'warning',
  'swap request open': 'warning', 'awaiting payment choice': 'warning', 'request pending': 'warning',

  submitted: 'info', 'ready for student review': 'info', 'schedule assigned': 'info', registered: 'info', current: 'info',

  'ready to process': 'teal',

  reopened: 'orange', 'deferred to next installment': 'orange', deferred: 'orange', outstanding: 'orange',
  probation: 'orange', unattended: 'orange', clash: 'orange',

  draft: 'purple', refunded: 'purple',

  'not started': 'neutral', 'not assigned': 'neutral', withdrawn: 'neutral', 'swap withdrawn': 'neutral',
};
export const statusBadgeClass = (status) => `badge-${STATUS_TONES[String(status ?? '').trim().toLowerCase()] ?? 'neutral'}`;
