// StudentDirectoryPage.jsx — search and filter all students
// Owner: Member 3 — Student & Advisor Admin

import PagePlaceholder from '../components/PagePlaceholder';

export default function StudentDirectoryPage() {
  return (
    <PagePlaceholder
      title="Students"
      owner="Member 3 — Student & Advisor Admin"
      requirements={[
        "Req 6: all students with type, major, semester, advisor, workflow status, blocking step, last update",
        "Req 7: search by student ID, full name or GUC email",
        "Req 8: filter by type, advisor, major, semester, standing, workflow status, blocking step, account status",
        "Req 9: click a row → student details",
      ]}
    />
  );
}
