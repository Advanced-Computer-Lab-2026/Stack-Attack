// PreferenceList.jsx — a student's scheduling preferences, written out in words
// Owner: Member 6 — Advising Builder
//
//   <PreferenceList items={prefs.items} />        // items are already in priority order
//   describePreference(item)                       // one preference as a sentence
//
// Used by the preferences form (Req 57) and the advisor's student details (Req 58).

export function describePreference(item) {
  switch (item.kind) {
    case 'preferredDay':
      return `Prefers classes on ${item.day}`;
    case 'avoidedDay':
      return `Avoids classes on ${item.day}`;
    case 'dayOff':
      return `Wants ${item.day} off`;
    case 'preferredTime':
      return `Prefers classes between ${item.from} and ${item.to}`;
    case 'avoidedTime':
      return `Avoids classes between ${item.from} and ${item.to}`;
    case 'preferredGroup': {
      const course = item.course?.code ? `${item.course.code} ${item.course.name ?? ''}`.trim() : 'a course';
      return `Prefers group ${item.groupNumber} of ${course}`;
    }
    default:
      return item.kind;
  }
}

export default function PreferenceList({ items = [] }) {
  if (items.length === 0) return <p className="muted">No preferences yet</p>;
  return (
    <ol>
      {items.map((item, i) => (
        <li key={`${item.kind}-${i}`}>{describePreference(item)}</li>
      ))}
    </ol>
  );
}