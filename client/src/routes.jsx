// routes.jsx — every page, who may open it, and its navbar label
// Owner: Whole team (shared)
//
// To add a page: create it in pages/, import it here, add one line below.
//   roles:        which roles may open it (leave out = every logged-in user)
//   studentTypes: for student pages, 'normal' and/or 'advising'
//   nav:          label in the navbar (leave out = not in the navbar)
//   group:        the heading it is listed under in the sidebar (Overview, Students, Requests…)
//   sprint:       2 = hidden from the navbar until Sprint 2 work starts

import HomePage from './pages/HomePage';
import ProfilePage from './pages/ProfilePage';
import MySchedulePage from './pages/MySchedulePage';
import OtherLectureTimesPage from './pages/OtherLectureTimesPage';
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
import GraduationPlanBuilderPage from './pages/GraduationPlanBuilderPage';
import MyExitExamsPage from './pages/MyExitExamsPage';
import MyGraduationPlanPage from './pages/MyGraduationPlanPage'; // Member 7: Req 114
import WhatIfPlannerPage from './pages/WhatIfPlannerPage';
import SharedPlansPage from './pages/SharedPlansPage';
import CoordinatorDashboardPage from './pages/CoordinatorDashboardPage';
import CoordinatorInsightsPage from './pages/CoordinatorInsightsPage';
import AtRiskStudentsPage from './pages/AtRiskStudentsPage'; // Sprint 3: early-warning system (Member 3)
import RiskCasePage from './pages/RiskCasePage';
import AvailabilityPage from './pages/AvailabilityPage'; // Sprint 3: advisor cover (Member 3)
import CoveragePage from './pages/CoveragePage';
import CoverHandoverPage from './pages/CoverHandoverPage';
import ExtraHoursRequestsPage from './pages/ExtraHoursRequestsPage'; // Member 3: Req 84-87
import MyExtraHoursPage from './pages/MyExtraHoursPage'; // Member 3: Req 88-93
import SandboxCheckoutPage from './pages/SandboxCheckoutPage'; // Member 3: Req 91, 93
import NotificationsPage from './pages/NotificationsPage';
import ActivityHistoryPage from './pages/ActivityHistoryPage';
import FinancialRecordsPage from './pages/FinancialRecordsPage'; // Member 7: Req 98-102, 127
import MandatoryRemovalsPage from './pages/MandatoryRemovalsPage'; // Req 65-69
import MySlotChangesPage from './pages/MySlotChangesPage'; // Req 40-42

const STAFF_ADVISING = ['advisor', 'coordinator'];

export const appRoutes = [
  // ----- everyone: the home dashboard (the logo links here) -----
  { path: '/home', element: <HomePage />, nav: 'Home', group: 'Overview' },

  // ----- students -----
  { path: '/my-schedule', element: <MySchedulePage />, roles: ['student'], nav: 'My schedule', group: 'My studies' },
  // Sprint 3 extra feature (Lecture Finder): not in the sidebar; reached from My schedule
  { path: '/my-schedule/other-times', element: <OtherLectureTimesPage />, roles: ['student'] },
  { path: '/what-if', element: <WhatIfPlannerPage />, roles: ['student'], nav: 'What-if planner', group: 'My studies' }, // What-if planner
  { path: '/my-slot-changes', element: <MySlotChangesPage />, roles: ['student'], studentTypes: ['advising'], nav: 'My slot changes', group: 'My studies' }, // Req 40-42
  { path: '/swaps', element: <SwapMarketPage />, roles: ['student'], studentTypes: ['normal'], nav: 'Group swaps', group: 'My studies' },
  { path: '/preferences', element: <PreferencesPage />, roles: ['student'], studentTypes: ['advising'], nav: 'Preferences', group: 'My studies' },
  { path: '/academic-history', element: <AcademicHistoryPage />, roles: ['student'], studentTypes: ['advising'], nav: 'Academic history', group: 'My studies' },
  // Req 89: not in the sidebar; reached from the student's Home page (See transactions)
  { path: '/wallet', element: <PaymentsPage />, roles: ['student'], studentTypes: ['advising'] },
  { path: '/exit-exams', element: <MyExitExamsPage />, roles: ['student'], studentTypes: ['advising'], nav: 'Exit exam', group: 'My studies' }, // Req 115
  { path: '/my-graduation-plan', element: <MyGraduationPlanPage />, roles: ['student'], studentTypes: ['advising'], nav: 'My graduation plan', group: 'My studies' }, // Req 114
  { path: '/my-extra-hours', element: <MyExtraHoursPage />, roles: ['student'], studentTypes: ['advising'], nav: 'Extra hours', group: 'My studies' }, // Req 88-93
  { path: '/my-extra-hours/checkout/:paymentId', element: <SandboxCheckoutPage />, roles: ['student'], studentTypes: ['advising'] }, // Req 91, 93

  // ----- advisors & coordinators -----
  { path: '/advising', element: <AdvisingWorkbenchPage />, roles: STAFF_ADVISING, nav: 'Advising students', group: 'Students' },
  { path: '/shared-plans', element: <SharedPlansPage />, roles: STAFF_ADVISING, nav: 'Shared plans', group: 'Students' }, // What-if planner: plans students share
  { path: '/advising/students/:studentId', element: <AdvisingStudentDetailPage />, roles: STAFF_ADVISING },
  { path: '/advising/students/:studentId/history', element: <AcademicHistoryPage />, roles: STAFF_ADVISING },
  { path: '/dashboard', element: <CoordinatorDashboardPage />, roles: ['coordinator'], nav: 'Pending work', group: 'Overview' }, // Req 122
  { path: '/insights', element: <CoordinatorInsightsPage />, roles: ['coordinator'], nav: 'Insights', group: 'Overview' }, // Coordinator Insights
  { path: '/at-risk', element: <AtRiskStudentsPage />, roles: STAFF_ADVISING, nav: 'At-risk students', group: 'Students' }, // Sprint 3: early warning
  { path: '/at-risk/:id', element: <RiskCasePage />, roles: STAFF_ADVISING }, // Sprint 3: early warning (notification link)
  { path: '/availability', element: <AvailabilityPage />, roles: ['advisor'], nav: 'My availability', group: 'Students' }, // Sprint 3: advisor cover
  { path: '/coverage', element: <CoveragePage />, roles: ['coordinator'], nav: 'Advisor cover', group: 'Students' }, // Sprint 3: advisor cover
  { path: '/cover/:id', element: <CoverHandoverPage />, roles: STAFF_ADVISING }, // Sprint 3: advisor cover (handover)
  { path: '/mandatory-removals', element: <MandatoryRemovalsPage />, roles: ['coordinator'], nav: 'Course removals', group: 'Requests' }, // Req 65-67
  { path: '/mandatory-removals/:id', element: <MandatoryRemovalsPage />, roles: ['coordinator'] }, // Req 68-69 (notification link)
  { path: '/extra-hours', element: <ExtraHoursRequestsPage />, roles: ['coordinator'], nav: 'Extra hours', group: 'Requests' }, // Req 84-87
  { path: '/requests', element: <RequestsPage />, roles: STAFF_ADVISING, nav: 'Slot changes', group: 'Requests' }, // Req 43-46
  { path: '/graduation', element: <GraduationPlanPage />, roles: STAFF_ADVISING, nav: 'Graduation plans', group: 'Requests' }, // Req 103-113
  { path: '/graduation/students/:studentId', element: <GraduationPlanBuilderPage />, roles: ['advisor'] }, // Req 103-108

  // ----- coordinators & admins -----
  { path: '/students', element: <StudentDirectoryPage />, roles: ['coordinator', 'admin'], nav: 'Students', group: 'Students' },
  { path: '/students/:id', element: <StudentDetailPage />, roles: ['coordinator', 'admin'] },
  { path: '/advisors', element: <AdvisorsPage />, roles: ['coordinator'], nav: 'Advisors', group: 'Students' },
  { path: '/templates', element: <ScheduleTemplatesPage />, roles: ['coordinator'], nav: 'Group schedules', group: 'Students' },
  { path: '/activity', element: <ActivityHistoryPage />, roles: ['coordinator', 'admin'], nav: 'Activity history', group: 'Records' }, // Req 123-126
  { path: '/financial-records', element: <FinancialRecordsPage />, roles: ['coordinator', 'admin'], nav: 'Financial records', group: 'Records' }, // Req 98-102, 127

  // ----- admins -----
  { path: '/catalogue', element: <CourseCataloguePage />, roles: ['admin'], nav: 'Terms & courses', group: 'Setup' },
  { path: '/offerings', element: <OfferingManagerPage />, roles: ['admin'], nav: 'Offerings', group: 'Setup' },

  // ----- everyone -----
  { path: '/profile', element: <ProfilePage /> }, // opened by clicking your name in the navbar
  { path: '/notifications', element: <NotificationsPage /> }, // opened from the bell, so not in the navbar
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
  return user ? '/home' : '/login';
}
