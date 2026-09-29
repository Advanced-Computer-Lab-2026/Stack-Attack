// ScheduleTemplatesPage.jsx — standard schedules per major, semester and group
// Owner: Member 5 — Schedules & Swaps

import PagePlaceholder from '../components/PagePlaceholder';

export default function ScheduleTemplatesPage() {
  return (
    <PagePlaceholder
      title="Group schedules"
      owner="Member 5 — Schedules & Swaps"
      requirements={[
        "Req 28: create a standard schedule for a major + semester + group number",
        "Req 29: update it",
        "Req 30: assign / reassign normal students to a group (copies the template into their schedule)",
      ]}
    />
  );
}
