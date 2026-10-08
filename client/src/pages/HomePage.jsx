// HomePage.jsx — the home screen every role lands on (the logo links here)
// Owner: Whole team (shared)
//
// Every role gets its own home screen (components/home):
//   normal student   → Today board     (next class, group, class days)
//   advising student → Advising file   (wallet, advisor, degree progress)
//   advisor          → Caseload        (my students and where each one is)
//   coordinator      → Operations      (group schedules, advisors, pipeline)
//   admin            → Control desk    (catalogue, offerings, terms, accounts)
//
// Pressing any box on the home screen tilts it in 3D (hooks/usePress3D).

import { useAuth } from '../context/AuthContext';
import usePress3D from '../hooks/usePress3D';
import { NormalStudentHome, AdvisingStudentHome } from '../components/home/StudentHome';
import { AdvisorHome, CoordinatorHome, AdminHome } from '../components/home/StaffHome';

export default function HomePage() {
  const { user } = useAuth();
  usePress3D(); // press any box: it tilts toward the pointer in 3D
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
