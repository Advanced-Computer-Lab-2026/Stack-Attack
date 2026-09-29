// StudentDetailPage.jsx — one student's details, advisor and status
// Owner: Member 3 — Student & Advisor Admin

import PagePlaceholder from '../components/PagePlaceholder';

export default function StudentDetailPage() {
  return (
    <PagePlaceholder
      title="Student details"
      owner="Member 3 — Student & Advisor Admin"
      requirements={[
        "Req 9: all details of the selected student",
        "Req 10 (Member 2): admin can activate / deactivate the account here",
      ]}
    />
  );
}
