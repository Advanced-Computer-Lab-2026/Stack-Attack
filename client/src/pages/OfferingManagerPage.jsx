// OfferingManagerPage.jsx — offerings, groups and time slots
// Owner: Member 4 — Terms, Courses & Offerings

import PagePlaceholder from '../components/PagePlaceholder';

export default function OfferingManagerPage() {
  return (
    <PagePlaceholder
      title="Course offerings"
      owner="Member 4 — Terms, Courses & Offerings"
      requirements={[
        "Req 22: create an offering with its lecture, tutorial and lab slots",
        "Req 23: view a term's offerings and open one",
        "Req 25–26: update / delete an offering or a slot (with capacity and clash rules)",
        "Req 27: publish / unpublish a term's offerings",
      ]}
    />
  );
}
