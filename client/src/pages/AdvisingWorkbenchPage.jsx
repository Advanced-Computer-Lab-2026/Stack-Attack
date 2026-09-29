// AdvisingWorkbenchPage.jsx — where advisors build advising schedules
// Owner: Member 6 — Advising Builder

import PagePlaceholder from '../components/PagePlaceholder';

export default function AdvisingWorkbenchPage() {
  return (
    <PagePlaceholder
      title="Advising students"
      owner="Member 6 — Advising Builder"
      requirements={[
        "Req 50: list advising students with advisor, workflow status, blocking step, last update",
        "Req 51: search by ID, name or email",
        "Req 52: filter by advisor (\"My assigned students\"), major, reason, schedule status, pending request",
        "Req 53: open a student's advising details",
        "Req 58: see the student's submitted preferences",
        "Req 61: see failed and unattended courses (mandatory candidates)",
        "Sprint 2: building the draft schedule",
      ]}
    />
  );
}
