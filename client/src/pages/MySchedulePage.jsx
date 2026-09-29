// MySchedulePage.jsx — a student's weekly calendar
// Owner: Member 5 — Schedules & Swaps

import PagePlaceholder from '../components/PagePlaceholder';

export default function MySchedulePage() {
  return (
    <PagePlaceholder
      title="My schedule"
      owner="Member 5 — Schedules & Swaps"
      requirements={[
        "Req 31: weekly calendar (Saturday–Thursday × 5 slots) with course code, name, type, time and room; show days off",
        "Req 32: registered courses, credit hours of each, total credit hours",
        "Req 33: click a course to see its lecture, tutorial and lab details",
        "Req 49: download / print the schedule",
      ]}
    />
  );
}
