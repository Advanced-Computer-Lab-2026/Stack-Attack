// calendar.tsx — month calendar inside a bento card (shadcn / 21st.dev "Calendar")
// Owner: Whole team (shared)
//
// Adapted for Stack Attack:
//  - next/link            → react-router <Link>
//  - the external booking link → a page inside the app (e.g. /my-schedule)
//  - random highlighted days → real marks passed in by the page
//    (class days for students, term deadlines for staff)
//  - text-text-tertiary / bg-bg-primary / border-border-primary … → GUC colours
//  - the week starts on Saturday, like the GUC week; Fridays are dimmed
//
//   <BentoCard eyebrow="This month" title="October" to="/my-schedule" cta="Open my week">
//     <Calendar weeklyDays={[6, 0, 1]} marks={[{ date: '2026-10-15', tone: 'red', label: 'Swap deadline' }]} />
//   </BentoCard>

import * as React from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

export type MarkTone = 'red' | 'gold' | 'ink';

export interface CalendarMark {
  date: Date | string;
  tone?: MarkTone;
  label: string;
}

// Saturday first, like the GUC week (JS: 0 = Sunday … 6 = Saturday)
const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];
const WEEK_LABELS = ['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr'];

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const toneClasses: Record<MarkTone, string> = {
  red: 'bg-guc-red text-white shadow-[0_6px_14px_-6px_rgba(196,22,28,0.9)]',
  gold: 'bg-guc-gold text-guc-ink',
  ink: 'bg-guc-ink text-guc-cream',
};

export interface CalendarProps {
  /** any day in the month to show (default: this month) */
  month?: Date;
  /** weekdays that repeat every week, e.g. days you have classes (0 = Sunday … 6 = Saturday) */
  weeklyDays?: number[];
  /** single dates with a label: deadlines, term start, … */
  marks?: CalendarMark[];
  /** weekdays shown faded (default: Friday) */
  offDays?: number[];
  className?: string;
}

export function Calendar({ month, weeklyDays = [], marks = [], offDays = [5], className }: CalendarProps) {
  const reduce = useReducedMotion();
  const today = new Date();
  const base = month ?? today;
  const year = base.getFullYear();
  const monthIndex = base.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const leadingBlanks = WEEK_ORDER.indexOf(firstWeekday);

  const markList = marks.map((m) => ({ ...m, day: new Date(m.date) }));

  const cells: Array<number | null> = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className={cn('w-full', className)}>
      <div className="grid grid-cols-7 gap-1 mb-1" aria-hidden="true">
        {WEEK_LABELS.map((d) => (
          <div key={d} className="text-center text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1" role="grid" aria-label={base.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}>
        {cells.map((dayNumber, i) => {
          if (dayNumber === null) return <div key={`blank-${i}`} aria-hidden="true" />;
          const date = new Date(year, monthIndex, dayNumber);
          const weekday = date.getDay();
          const mark = markList.find((m) => sameDay(m.day, date));
          const isToday = sameDay(date, today);
          const isWeekly = weeklyDays.includes(weekday);
          const isOff = offDays.includes(weekday);
          const label = [
            date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
            isToday ? 'today' : '',
            mark?.label ?? '',
            !mark && isWeekly ? 'class day' : '',
          ]
            .filter(Boolean)
            .join(', ');

          return (
            <motion.div
              key={dayNumber}
              role="gridcell"
              aria-label={label}
              title={mark?.label ?? (isWeekly ? 'Class day' : undefined)}
              initial={reduce ? false : { opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, delay: reduce ? 0 : 0.012 * i, ease: [0.23, 1, 0.32, 1] }}
              className={cn(
                'relative grid h-10 place-items-center rounded-lg text-[13px] font-bold tabular-nums select-none',
                'transition-transform duration-150 hover:scale-110',
                mark
                  ? toneClasses[mark.tone ?? 'red']
                  : isWeekly
                    ? 'bg-guc-red-soft text-guc-red-deep'
                    : isOff
                      ? 'text-muted-foreground/50'
                      : 'text-foreground',
                isToday && 'outline-2 outline-offset-1 outline-guc-gold outline'
              )}
            >
              {dayNumber}
              {isToday && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-guc-gold" aria-hidden="true" />}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export interface BentoCardProps {
  eyebrow?: string;
  title: string;
  description?: string;
  /** page inside the app the card links to */
  to?: string;
  cta?: string;
  legend?: Array<{ tone: MarkTone | 'soft'; label: string }>;
  className?: string;
  children?: React.ReactNode;
}

const legendDot: Record<string, string> = {
  red: 'bg-guc-red',
  gold: 'bg-guc-gold',
  ink: 'bg-guc-ink',
  soft: 'bg-guc-red-soft ring-1 ring-guc-red/40',
};

export function BentoCard({ eyebrow, title, description, to, cta = 'Open', legend = [], className, children }: BentoCardProps) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      whileHover={reduce ? undefined : { y: -4 }}
      transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      className={cn(
        'group relative flex flex-col gap-4 overflow-hidden rounded-[var(--radius)] border border-border bg-card p-6 shadow-[var(--shadow)]',
        className
      )}
    >
      {/* gold corner glow that wakes up on hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-guc-gold/20 blur-2xl transition-opacity duration-500 opacity-40 group-hover:opacity-100"
      />
      <header className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && <div className="text-[12px] font-extrabold uppercase tracking-[0.14em] text-guc-gold-deep">{eyebrow}</div>}
          <h2 className="!m-0 font-display text-[22px] font-semibold text-foreground">{title}</h2>
          {description && <p className="!mb-0 !mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      </header>
      <div className="relative">{children}</div>
      {(legend.length > 0 || to) && (
        <footer className="relative mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap gap-3 text-[12px] font-semibold text-muted-foreground">
            {legend.map((l) => (
              <span key={l.label} className="inline-flex items-center gap-1.5">
                <span className={cn('h-2.5 w-2.5 rounded-[3px]', legendDot[l.tone])} aria-hidden="true" />
                {l.label}
              </span>
            ))}
          </div>
          {to && (
            <Link
              to={to}
              className="inline-flex items-center gap-1.5 rounded-full bg-guc-ink px-4 py-2 text-[13px] font-bold !text-guc-cream !no-underline transition-colors hover:bg-guc-red"
            >
              {cta}
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          )}
        </footer>
      )}
    </motion.section>
  );
}

export default BentoCard;
