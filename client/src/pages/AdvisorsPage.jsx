// AdvisorsPage.jsx — add/remove advisors and assign them to students
// Owner: Member 3 — Student & Advisor Admin

import PagePlaceholder from '../components/PagePlaceholder';

export default function AdvisorsPage() {
  return (
    <PagePlaceholder
      title="Advisors"
      owner="Member 3 — Student & Advisor Admin"
      requirements={[
        "Req 11: add an advisor by GUC email (show their full name when the email is valid)",
        "Req 12: remove an advisor (keeps their history)",
        "Req 13: the advisor gets an email when added or removed",
        "Req 14: assign / reassign an advisor to an advising student",
      ]}
    />
  );
}
