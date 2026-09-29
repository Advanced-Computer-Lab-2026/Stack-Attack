// ProfilePage.jsx — "my profile" for every role
// Owner: Member 2 — Login & Accounts

import PagePlaceholder from '../components/PagePlaceholder';

export default function ProfilePage() {
  return (
    <PagePlaceholder
      title="My profile"
      owner="Member 2 — Login & Accounts"
      requirements={[
        "Req 4: name, GUC email, role; students also see ID, type, major, semester, standing, advisor, schedule status",
        "Req 15 (Member 3): advising students see their advisor's name and email",
      ]}
    />
  );
}
