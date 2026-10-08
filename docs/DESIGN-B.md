# Design B: "Campus Bloom" (front-end design guide)

Owner: Whole team (shared). Branch: `design/b`. Everything here is already built into
`client/src/styles/theme.css` (tokens) and the shared components; this file explains
the choices so the team can keep new pages consistent.

Made with the skills the team asked for: frontend-design, design-taste-frontend-v1,
color-system, color-palette, spacing-system, design-principles, illustration-style,
find-animation-opportunities, metrics-definition and pick-ui-library, plus the 21st.dev
connector. The arena skill was skipped on purpose (cost).

## 1. Design principles (ranked: when two conflict, the higher one wins)

1. **Today first.** Every home screen answers "what do I need to do now?" before anything
   else. *Do:* put today's classes, deadlines and unread items at the top. *Don't:* open a
   page with a wall of settings or a long table. *Trade-off:* less room for "nice to know" data.
2. **One role, one home.** Students, advisors, coordinators and admins each get a home made
   for their job, with their own main action. *Don't:* show a student a link they can't open.
3. **Calm by default, colour with a job.** Purple = action, light blue = information,
   red = "look here" (today, deadlines, the page you're on, unread). *Don't:* use red to
   decorate. *Trade-off:* fewer "fun" colour moments in exchange for colour that means something.
4. **Readable for everyone.** Every text colour pair passes WCAG AA, form fields have 3:1
   borders, focus is always visible, nothing scrolls sideways on a 400px phone.
5. **Plain words.** Buttons say what happens ("Set my preferences", not "Submit").
   Errors say what went wrong and how to fix it. Sentence case everywhere, no all-caps labels.

## 2. Colour system

Light mode: white surfaces on `#fbfbfe`, one soft colour band across the top of the page
(purple, red and light blue fading out). Nothing moves in the background; this is
deliberately different from Design A's drifting blobs, grid and flowing lines.

| Role | Light | Dark | Used for |
| --- | --- | --- | --- |
| Action | `#7c3aed` purple (white text 5.7:1) | same | main buttons, active nav icon |
| Links / focus | `#6d28d9` (7.1:1 on white) | `#c4b5fd` | links, focus ring |
| Information | `#023e8a` deep blue on `#e0f4fb` | `#8fdcf0` | info alerts, tutorial badges |
| Highlight | `#e11d48` red (marks); `#be123c` red text (6.3:1) | `#fb7185` / `#fda4af` | today, deadlines, active page marker, unread counts |
| Decoration only | `#48cae4` light blue, `#cdb4db` lilac | same | illustration slots, tints, avatars |
| Headings | `#2e1065` deep purple (15:1) | `#f6f2ff` | h1-h3 |
| Body / muted | `#1f1836` / `#564f73` (6.7:1) | `#f1edfb` / `#b3aacb` | text |
| Success / warning / error | `#166534` / `#7c4a03` / `#b42330` on their soft tints | `#86efac` / `#f6c86c` / `#fca5a5` | alerts, badges |
| Form field border | `#8a81ab` (3.6:1) | 45% lilac | inputs, selects |

Red is a highlight, errors are a different, darker red (`#b42330`) and always come with an
icon and words, so colour is never the only signal.

### Tonal scales (for new components)

**Purple** (base #7c3aed)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#f8f5fe` | 1.1:1 |
| 100 | `#efe7fd` | 1.2:1 |
| 200 | `#ddccfa` | 1.5:1 |
| 300 | `#c4a6f7` | 2.1:1 |
| 400 | `#a375f2` | 3.3:1 |
| 500 | `#7c3aed` | 5.7:1 |
| 600 | `#6931c8` | 7.3:1 |
| 700 | `#572aa7` | 9.2:1 |
| 800 | `#462286` | 11.5:1 |
| 900 | `#371b6a` | 13.7:1 |

**Light blue** (base #48cae4)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#f6fcfe` | 1.0:1 |
| 100 | `#e9f9fc` | 1.1:1 |
| 200 | `#cff1f8` | 1.2:1 |
| 300 | `#ade7f3` | 1.4:1 |
| 400 | `#7fdaec` | 1.6:1 |
| 500 | `#48cae4` | 1.9:1 |
| 600 | `#3ea7c1` | 2.8:1 |
| 700 | `#3589a1` | 4.0:1 |
| 800 | `#2c6a82` | 6.0:1 |
| 900 | `#244f67` | 8.8:1 |

**Red** (base #e11d48)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#fef4f6` | 1.1:1 |
| 100 | `#fbe4e9` | 1.2:1 |
| 200 | `#f7c4cf` | 1.5:1 |
| 300 | `#f299ad` | 2.1:1 |
| 400 | `#ea617f` | 3.2:1 |
| 500 | `#e11d48` | 4.7:1 |
| 600 | `#bb1a41` | 6.3:1 |
| 700 | `#9a173a` | 8.2:1 |
| 800 | `#781434` | 10.8:1 |
| 900 | `#5b112e` | 13.4:1 |

**Deep blue** (base #023e8a)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#f2f5f9` | 1.1:1 |
| 100 | `#e1e8f1` | 1.2:1 |
| 200 | `#bdcde1` | 1.6:1 |
| 300 | `#8da8ca` | 2.4:1 |
| 400 | `#4e78ad` | 4.6:1 |
| 500 | `#023e8a` | 10.2:1 |
| 600 | `#053577` | 11.8:1 |
| 700 | `#072c66` | 13.5:1 |
| 800 | `#092455` | 15.1:1 |
| 900 | `#0b1d46` | 16.4:1 |

**Lilac** (base #cdb4db)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#fcfbfd` | 1.0:1 |
| 100 | `#f9f6fb` | 1.1:1 |
| 200 | `#f2ecf6` | 1.2:1 |
| 300 | `#e8ddef` | 1.3:1 |
| 400 | `#dccae6` | 1.5:1 |
| 500 | `#cdb4db` | 1.9:1 |
| 600 | `#ab95b9` | 2.7:1 |
| 700 | `#8d7a9b` | 3.9:1 |
| 800 | `#6e5f7e` | 5.8:1 |
| 900 | `#544763` | 8.5:1 |

Rule of thumb: a step with 4.5:1 or more works as text on white, or as a fill behind white
text; lower steps are backgrounds and decoration.

## 3. Spacing

Base unit 4px. Scale: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16,
`--space-5` 24, `--space-6` 32, `--space-7` 48, `--space-8` 64. Never use a value off the scale.

| Type | Value | Where |
| --- | --- | --- |
| Inset (card) | `--space-6` (32), `--space-5` on phones | `.card` |
| Inset (hero) | `--space-7` x `--space-6` | `.home-hero` |
| Stack between sections | `--space-6` | page header, hero, stat row |
| Stack inside a card | `--space-3` to `--space-4` | lists, form fields |
| Grid gap | `--space-5` | `.grid-2`, `.grid-3`, `.stat-grid`, `.split` |
| Page margin | `--space-6` desktop, `--space-4` phones | `.app-main` |

Density: tables use the comfortable mode (16px row padding); compact pages can drop one step.

## 4. Illustration style: "timetable slots"

- **Shape:** rounded rectangles (8px corners) in a 5 x 3 grid, like a week of class slots.
  Geometric, flat, no outlines, no characters, no stock photos.
- **Colour:** filled slots in the role colour, a few light blue and red slots, empty slots in
  the muted surface; one dashed "next" slot shows something still to come.
- **Where:** home hero (each role has its own pattern), 404 ("This slot is empty"), coming-soon
  pages. Classes: `.hero-week` with `i.on`, `i.soft`, `i.sky`, `i.hot`, `i.next`.
- **Rules:** decoration only (always `aria-hidden`), never carries information on its own,
  hidden on phones in the hero so the actions stay above the fold. Only the dashed slot moves.

## 5. Motion review (find-animation-opportunities)

| # | Where | Before | Purpose | How often | Now |
| --- | --- | --- | --- | --- | --- |
| 1 | Phone menu (`Navbar.jsx`) | 320ms ease-out | Spatial consistency | Occasional | 360ms `--ease-drawer` cubic-bezier(0.32, 0.72, 0, 1), exits the same edge |
| 2 | Home hero (`HomePage.jsx`) | every block on every page faded up | Preventing a jarring change | Once a visit | Only the hero rises in (420ms ease-out); other pages appear instantly |
| 3 | Stat numbers | "…" swapped to the number | State indication | Occasional | 240ms fade + 4px rise when the value arrives |
| 4 | Alerts | appear in place | Feedback | Occasional | 300ms slide-in, announced to screen readers, scrolled into view |

Rejected on purpose:
- **Sidebar link hover/press:** used tens of times a day; motion would only slow it down.
- **Background blobs:** drifting decoration behind data people are reading; removed.
- **Table rows:** functional data; rows don't animate in.
- **Notification bell badge pulse:** repeated attention-grabbing; removed.

Reduced motion: every animation drops to near zero under `prefers-reduced-motion`.

## 6. UX metrics (HEART, Sprint 1)

| Metric | Definition | How to measure | Target |
| --- | --- | --- | --- |
| Task success: preferences sent | % of advising students who send preferences before the deadline | count submitted / advising students at deadline | 90% |
| Task success: find today's room | Student opens Home and finds the room of their next class | 5-student hallway test, time + success | 5/5 in under 10 s |
| Adoption: role home used | % of sessions that start on /home and click its main action | page events (when analytics is added) | 60% |
| Happiness | "This was easy to use" 1-5 after advising | one-question survey | 4.2+ |
| Errors | form submissions that come back with an error | server 4xx on form endpoints / total | under 5% |

## 7. Libraries (pick-ui-library)

Already used: `clsx`, `class-variance-authority`, `@radix-ui/react-slot`, Tailwind v4 (no preflight).
Recommended next, not installed yet (each needs a team decision):
- **Toasts:** Sonner, if pages move from inline alerts to toasts.
- **Animated numbers:** NumberFlow, for the home stat tiles.
- **Dialogs / menus:** base-ui, instead of hand-built pop-ups.

## 8. 21st.dev components

- `components/ui/liquid-glass-button.tsx`: main action on Home and the 404 page.
- `components/ui/calendar.tsx`: "This month" card on Home. Adapted: react-router `Link`
  instead of `next/link`, props for text/link/highlighted days (today and the advising
  deadline instead of random days), fixed the empty cells before the 1st, no button inside
  the card link, fits phones. Its indigo classes follow our purple through `tailwind.css`.
- Looked at for reference (not installed): uiable "Sidebar 1", unlumen "Animated Sidebar",
  cnippet "Empty" empty-state block.
