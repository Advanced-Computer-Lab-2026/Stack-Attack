// routes.jsx — every page, who may open it, and its navbar label
// Owner: Whole team (shared)
//
// To add a page: create it in pages/, import it here, add one line below.
//   roles:        which roles may open it (leave out = every logged-in user)
//   studentTypes: for student pages, 'normal' and/or 'advising'
//   nav:          label in the navbar (leave out = not in the navbar)
//   sprint:       2 = hidden from the navbar until Sprint 2 work starts

import ProfilePage from './pages/ProfilePage';
import MySchedulePage from './pages/MySchedulePage';
import SwapMarketPage from './pages/SwapMarketPage';
import PreferencesPage from './pages/PreferencesPage';
import AcademicHistoryPage from './pages/AcademicHistoryPage';
import PaymentsPage from './pages/PaymentsPage';
import StudentDirectoryPage from './pages/StudentDirectoryPage';
import StudentDetailPage from './pages/StudentDetailPage';
import AdvisorsPage from './pages/AdvisorsPage';
import AdvisingWorkbenchPage from './pages/AdvisingWorkbenchPage';
import AdvisingStudentDetailPage from './pages/AdvisingStudentDetailPage';
import ScheduleTemplatesPage from './pages/ScheduleTemplatesPage';
import CourseCataloguePage from './pages/CourseCataloguePage';
import OfferingManagerPage from './pages/OfferingManagerPage';
import RequestsPage from './pages/RequestsPage';
import GraduationPlanPage from './pages/GraduationPlanPage';
import CoordinatorDashboardPage from './pages/CoordinatorDashboardPage';
import NotificationsPage from './pages/NotificationsPage';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';

const STAFF_ADVISING = ['advisor', 'coordinator'];

export const appRoutes = [
  // ----- students -----
  { path: '/my-schedule', element: <MySchedulePage />, roles: ['student'], nav: 'My schedule' },
  { path: '/swaps', element: <SwapMarketPage />, roles: ['student'], studentTypes: ['normal'], nav: 'Group swaps' },
  { path: '/preferences', element: <PreferencesPage />, roles: ['student'], studentTypes: ['advising'], nav: 'Preferences' },
  { path: '/academic-history', element: <AcademicHistoryPage />, roles: ['student'], studentTypes: ['advising'], nav: 'Academic history' },
  { path: '/wallet', element: <PaymentsPage />, roles: ['student'], studentTypes: ['advising'], nav: 'Wallet' },

  // ----- advisors & coordinators -----
  { path: '/advising', element: <AdvisingWorkbenchPage />, roles: STAFF_ADVISING, nav: 'Advising students' },
  { path: '/advising/students/:studentId', element: <AdvisingStudentDetailPage />, roles: STAFF_ADVISING },
  { path: '/advising/students/:studentId/history', element: <AcademicHistoryPage />, roles: STAFF_ADVISING },
  { path: '/dashboard', element: <CoordinatorDashboardPage />, roles: ['coordinator'], nav: 'Dashboard', sprint: 2 },
  { path: '/requests', element: <RequestsPage />, roles: STAFF_ADVISING, nav: 'Requests', sprint: 2 },
  { path: '/graduation', element: <GraduationPlanPage />, roles: STAFF_ADVISING, nav: 'Graduation plans', sprint: 2 },

  // ----- coordinators & admins -----
  { path: '/students', element: <StudentDirectoryPage />, roles: ['coordinator', 'admin', 'advisor', 'student'], nav: 'Students' },
  { path: '/students/:id', element: <StudentDetailPage />, roles: ['coordinator', 'admin'] },
  { path: '/advisors', element: <AdvisorsPage />, roles: ['coordinator'], nav: 'Advisors' },
  { path: '/templates', element: <ScheduleTemplatesPage />, roles: ['coordinator'], nav: 'Group schedules' },

  // ----- admins -----
  { path: '/catalogue', element: <CourseCataloguePage />, roles: ['admin'], nav: 'Terms & courses' },
  { path: '/offerings', element: <OfferingManagerPage />, roles: ['admin'], nav: 'Offerings' },

  // ----- everyone -----
  { path: '/profile', element: <ProfilePage />, nav: 'Profile' },
  { path: '/notifications', element: <NotificationsPage />, nav: 'Notifications' },
  { path: '/login', element: <LoginPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
];

// Change to 2 when Sprint 2 starts, so those links appear
const CURRENT_SPRINT = 1;

function canOpen(route, user) {
  if (route.roles && !route.roles.includes(user.role)) return false;
  if (route.studentTypes && user.role === 'student' && !route.studentTypes.includes(user.studentType)) return false;
  return true;
}

export function navLinksFor(user) {
  return appRoutes.filter((r) => r.nav && (r.sprint ?? 1) <= CURRENT_SPRINT && canOpen(r, user));
}

// Where each role lands after logging in
export function homePathFor(user) {
  switch (user?.role) {
    case 'student': return '/profile';
    case 'advisor': return '/profile';
    case 'coordinator': return '/profile';
    case 'admin': return '/profile';
    default: return '/login';
  }
}
