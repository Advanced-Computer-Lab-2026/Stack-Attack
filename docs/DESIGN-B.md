# Design B: "Campus Ember" (front-end design guide)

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
3. **Calm by default, colour with a job.** Crimson = action, orange = "look here" (today,
   deadlines, the page you're on, unread), light green = done or fresh. *Don't:* use orange to
   decorate. *Trade-off:* fewer "fun" colour moments in exchange for colour that means something.
4. **Readable for everyone.** Every text colour pair passes WCAG AA, form fields have 3:1
   borders, focus is always visible, nothing scrolls sideways on a 400px phone.
5. **Plain words.** Buttons say what happens ("Set my preferences", not "Submit").
   Errors say what went wrong and how to fix it. Sentence case everywhere, no all-caps labels.

## 2. Colour system

Palette: crimson `#c1121f`, cream `#fdf0d5`, orange `#fb8b24`, light green `#b5e48c`,
dark slate `#22333b`. Light mode is warm cream with white cards and a light cream sidebar;
one soft crimson, orange and green band sits across the top of the page and never moves.
Dark mode is deep slate with cream text.

| Role | Light | Dark | Used for |
| --- | --- | --- | --- |
| Action | `#c1121f` crimson (white text 6.4:1) | same | main buttons, active nav icon, links |
| Highlight | `#fb8b24` orange, always with slate text (5.9:1) | same | today, deadlines, unread counts, active-page marker |
| Fresh / done | `#b5e48c` light green fills; `#2f5418` green text | `#b5e48c` | success, illustration slots, avatars |
| Text and headings | `#22333b` slate (12:1 on cream); muted `#4f5d63` (5.9:1 on cream) | `#fdf0d5` / `#c9bea6` | all text |
| Information | slate on `#e7edef` | `#c3d3da` | info alerts |
| Warning | `#874000` on `#feead3` | `#fdb36f` | warnings |
| Error | `#8e0c16` on `#fbe0e0` (darker than the action crimson, always with an icon and words) | `#ff9aa1` | errors |
| Background | `#fdf0d5` cream; cards `#ffffff` | `#121c21` / `#1a282f` | page, cards |
| Form field border | `#8c7a55` (3:1+ on white and cream) | 45% cream | inputs, selects |

Orange and light green are never used as text on white or cream (they're too light);
they are fills with slate text on top.

### Tonal scales (for new components)

**Crimson** (base #c1121f)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#fcf3f4` | 1.1:1 |
| 100 | `#f8e3e4` | 1.2:1 |
| 200 | `#efc1c5` | 1.6:1 |
| 300 | `#e3949a` | 2.3:1 |
| 400 | `#d45962` | 3.9:1 |
| 500 | `#c1121f` | 6.2:1 |
| 600 | `#a2141f` | 7.9:1 |
| 700 | `#861520` | 9.8:1 |
| 800 | `#6a1720` | 12.0:1 |
| 900 | `#511820` | 14.0:1 |

**Orange** (base #fb8b24)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#fff9f4` | 1.0:1 |
| 100 | `#fff1e5` | 1.1:1 |
| 200 | `#fee1c6` | 1.3:1 |
| 300 | `#fdcb9c` | 1.5:1 |
| 400 | `#fcae66` | 1.8:1 |
| 500 | `#fb8b24` | 2.4:1 |
| 600 | `#d17723` | 3.3:1 |
| 700 | `#ac6523` | 4.5:1 |
| 800 | `#865422` | 6.4:1 |
| 900 | `#664422` | 8.7:1 |

**Light green** (base #b5e48c)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#fbfef9` | 1.0:1 |
| 100 | `#f6fcf1` | 1.0:1 |
| 200 | `#ecf8e1` | 1.1:1 |
| 300 | `#def3cb` | 1.2:1 |
| 400 | `#cbecae` | 1.3:1 |
| 500 | `#b5e48c` | 1.5:1 |
| 600 | `#98c079` | 2.1:1 |
| 700 | `#7ea068` | 3.0:1 |
| 800 | `#648056` | 4.4:1 |
| 900 | `#4d6448` | 6.5:1 |

**Slate** (base #22333b)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#f4f5f5` | 1.1:1 |
| 100 | `#e4e7e7` | 1.2:1 |
| 200 | `#c6cacc` | 1.7:1 |
| 300 | `#9ca3a7` | 2.6:1 |
| 400 | `#647076` | 5.1:1 |
| 500 | `#22333b` | 13.1:1 |
| 600 | `#1f2f36` | 13.8:1 |
| 700 | `#1d2b32` | 14.5:1 |
| 800 | `#1a282e` | 15.1:1 |
| 900 | `#18242a` | 15.9:1 |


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
| 5 | Home hero background | static gradient | Delight (seen once per visit) | Once a visit | Slow animated gradient (speed 6 of 100); still under reduced motion |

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
  the card link, fits phones. Its indigo classes follow our crimson through `tailwind.css`.
- `components/ui/animated-gradient.tsx`: slow WebGL gradient behind the Home hero, in cream,
  orange and crimson tints (deep slate tints in dark mode). It stands still for people who ask
  their system for reduced motion, and the hero's normal background shows if WebGL is missing.
  The hero needs `isolation: isolate` so the gradient's `z-index: -1` stays inside it.
- `components/ui/shiny-button.tsx`: the main action in the Home hero (slate with an orange
  shine; crimson in dark mode, see `.shiny-cta.brand`). Adapted: plain `<style>` instead of the
  Next.js-only `<style jsx>`, and no Inter font import.
- Looked at for reference (not installed): uiable "Sidebar 1", unlumen "Animated Sidebar",
  cnippet "Empty" empty-state block.
