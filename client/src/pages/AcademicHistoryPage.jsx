// AcademicHistoryPage.jsx — academic history and transcript of one student
// Owner: Member 7 — Requests, Payments & Graduation

import PagePlaceholder from '../components/PagePlaceholder';

export default function AcademicHistoryPage() {
  return (
    <PagePlaceholder
      title="Academic history"
      owner="Member 7 — Requests, Payments & Graduation"
      requirements={[
        "Req 54: completed courses with grades, current courses, remaining courses (credit hours, prerequisites, offering season); advisor, major, GPA, completed hours, semester",
        "Req 55: choose an academic year → transcript (Winter, Spring, Summer, makeups)",
        "Req 56: download the transcript as a PDF",
        "Same page is used by advisors/coordinators at /advising/students/:studentId/history",
      ]}
    />
  );
}
