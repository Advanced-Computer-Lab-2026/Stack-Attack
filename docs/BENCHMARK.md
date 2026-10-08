# Benchmark: Stack Attack (Design B) vs student schedule and advising products

Owner: Whole team (shared). Written October 2026 from public product pages, university
help pages and student reporting (sources at the end). Scores are a design review, not
user testing: treat them as a starting point for Sprint 2 priorities.

## 1. Who we compared against

| Product | What it is | Closest to which part of Stack Attack |
| --- | --- | --- |
| **MyStudyLife** | Student planner app: classes, tasks, exams, reminders, synced across web, phone and tablet | Student home, My schedule |
| **Coursicle** | Visual schedule builder with real-time "seat opened" alerts, web + mobile, dark mode | Group swaps, schedule building |
| **Ellucian Banner (Self-Service)** | University registration system with "Plan Ahead" and a visual weekly schedule | Offerings, registration |
| **Stellic** | Degree audit and planning: term-by-term plans, requirements, approvals, progress reports | Academic history, advising, graduation plans |
| **EAB Navigate360** | Advising platform: book advisors, availability, appointment summaries, caseloads, notes | Advisor and coordinator workbench |
| **Google Calendar** | The calendar most students already live in | Calendar, today view |

## 2. What we scored (1 = missing, 5 = best in class)

1. **Today at a glance**: can you see what matters today within 5 seconds?
2. **Weekly schedule**: how clear is the timetable view?
3. **Deadlines and reminders**: are deadlines visible before they're missed?
4. **Advising workflow**: preferences, approvals, notes, status between student and advisor
5. **Caseload view**: can staff see who needs attention?
6. **Role-specific home**: does each role get a home made for its job?
7. **Phones**: usable on a 400px screen?
8. **Clarity and accessibility**: plain words, contrast, keyboard use

## 3. Comparison matrix

| Criterion | Stack Attack (B) | MyStudyLife | Coursicle | Banner | Stellic | Navigate360 | Google Calendar |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Today at a glance | 4 | 5 | 3 | 2 | 2 | 3 | 5 |
| Weekly schedule | 3 | 4 | 5 | 4 | 2 | 2 | 5 |
| Deadlines and reminders | 3 | 5 | 4 | 2 | 3 | 3 | 4 |
| Advising workflow | 3 | 1 | 1 | 2 | 5 | 4 | 1 |
| Caseload view | 2 | 1 | 1 | 2 | 3 | 5 | 1 |
| Role-specific home | 5 | 2 | 2 | 2 | 3 | 3 | 1 |
| Phones | 4 | 5 | 5 | 2 | 3 | 4 | 5 |
| Clarity and accessibility | 4 | 4 | 4 | 2 | 3 | 3 | 4 |
| **Total (40)** | **28** | **27** | **25** | **18** | **24** | **27** | **26** |

Reading it: Stack Attack is the only product here that covers both the student's week and
the advising process in one place, and its role-specific homes are a real strength. It is
behind the student apps on reminders and the weekly view, and behind Navigate360 on
caseloads.

## 4. Journey comparison: "advising student sends preferences before the deadline"

| Step | Stack Attack (B) today | Best practice seen |
| --- | --- | --- |
| Learns a deadline exists | Notification + "Preferences: Not sent yet" tile + red day on the Home calendar | MyStudyLife: reminders ahead of the date, not only on it |
| Finds where to act | Big "Set my preferences" button on Home | Same (good) |
| Fills in preferences | Ranked list form | Stellic: shows progress toward requirements while planning |
| Knows it worked | Success message on the page | Navigate360: a summary that both student and advisor can see later |
| Advisor follows up | Advisor opens the list and filters | Navigate360: caseload with status, notes and "needs attention" first |

## 5. Opportunities (impact vs effort)

| # | Opportunity | Learned from | Impact | Effort |
| --- | --- | --- | --- | --- |
| 1 | Show **today's classes and rooms** on the student Home (data already exists for My schedule) | MyStudyLife, Google Calendar | High | Low |
| 2 | **Deadline countdown** ("5 days left") and a reminder 3 days and 1 day before | MyStudyLife | High | Low |
| 3 | **Status chips on the advisor list**: preferences sent / not sent / approved, with "not sent" first | Navigate360 | High | Medium |
| 4 | **Add to my calendar** (.ics download of the week) | Google Calendar | Medium | Low |
| 5 | **Shared advising notes** visible to the student and their advisor | Navigate360, Stellic | Medium | Medium |
| 6 | Show **groups and sections**, not only course names, when building schedules | Banner's "Plan Ahead" pain point | Medium | Medium |
| 7 | A short **"What's new" note** when the layout changes | Banner's surprise-redesign frustration | Low | Low |

Quick wins for Sprint 2: 1, 2 and 7. Bigger bets: 3 and 5.

## 6. Recommendations

1. Keep the role-specific homes and calendar: they are what no competitor does well.
2. Make the student Home a true "today" view (opportunities 1 and 2) before adding anything new.
3. Build the advisor caseload around status, not just a searchable list (opportunity 3).
4. When the redesign ships, tell students first (opportunity 7): Banner shows how a
   surprise new layout frustrates people even when it is better.

## Sources

- MyStudyLife: [App Store listing](https://apps.apple.com/id/app/id910639339), [MyStudyLife blog: best study apps 2026](https://mystudylife.com/best-study-apps-for-students-2026/)
- Coursicle: [Coursicle vs MyStudyLife](https://www.coursicle.com/blog/mystudylife-vs-coursicle-the-best-college-planning-app-for-class-registration-and-scheduling/), [App Store listing](https://apps.apple.com/us/app/coursicle/id1187418307)
- Banner: [Berkeley Beacon: updated registration system draws praise, frustration](https://berkeleybeacon.com/updated-registration-system-draws-praise-frustration/), [Centenary College: Self-Service Banner registration](https://www.centenary.edu/directories/offices-services-directory/registrar/self-service-banner-registration/self-service-banner-registration-resources)
- Stellic: [University of Nebraska–Lincoln: Stellic for advisors](https://registrar.unl.edu/faculty-and-staff/stellic/stellic-advisors), [Case Western: degree planning](https://case.edu/registrar/faculty-staff/undergraduate-advisors/degree-planning)
- Navigate360: [University of New Hampshire: EAB Navigate360 overview](https://td.usnh.edu/TDClient/60/Portal/KB/ArticleDet?ID=1853), [University of South Carolina: Navigate360 for students](https://sc.edu/about/offices_and_divisions/carolina-experience/about/navigate-360/students/index.php)
