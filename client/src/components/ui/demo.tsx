// demo.tsx — example of the calendar bento card (not used by any page)
// Owner: Whole team (shared)

import { BentoCard, Calendar } from '@/components/ui/calendar';

export default function CalendarDemo() {
  const now = new Date();
  const inTenDays = new Date(now.getFullYear(), now.getMonth(), Math.min(now.getDate() + 10, 28));
  return (
    <BentoCard
      eyebrow="This month"
      title={now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
      description="Your class days and the next deadline."
      to="/my-schedule"
      cta="Open my week"
      legend={[
        { tone: 'soft', label: 'Class day' },
        { tone: 'red', label: 'Deadline' },
      ]}
    >
      <Calendar weeklyDays={[6, 0, 2]} marks={[{ date: inTenDays, tone: 'red', label: 'Swap deadline' }]} />
    </BentoCard>
  );
}
