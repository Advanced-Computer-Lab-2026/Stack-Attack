// HomePage.jsx — the home screen every role lands on (the logo links here)
// Owner: Whole team (shared)
//
// Every role gets its own home screen (components/home):
//   normal student   → Today board     (next class, group, class days)
//   advising student → Advising file   (wallet, advisor, degree progress)
//   advisor          → Caseload        (my students and where each one is)
//   coordinator      → Operations      (group schedules, advisors, pipeline)
//   admin            → Control desk    (catalogue, offerings, terms, accounts)

import { useAuth } from '../context/AuthContext';
import { NormalStudentHome, AdvisingStudentHome } from '../components/home/StudentHome';
import { AdvisorHome, CoordinatorHome, AdminHome } from '../components/home/StaffHome';

export default function HomePage() {
  const { user } = useAuth();
  switch (user.role) {
    case 'student':
      return user.studentType === 'advising' ? <AdvisingStudentHome /> : <NormalStudentHome />;
    case 'advisor':
      return <AdvisorHome />;
    case 'coordinator':
      return <CoordinatorHome />;
    case 'admin':
      return <AdminHome />;
    default:
      return null;
  }
}
