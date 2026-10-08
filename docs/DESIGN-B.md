# Design B: "Campus Crest" (front-end design guide)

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
3. **Calm by default, colour with a job.** Navy = frame, gold = "look here" (the page you're on,
   today), red = action, purple = links and tutorials, velvet = accent text. *Don't:* use gold to decorate. *Trade-off:* fewer "fun" colour moments in exchange for colour that means something.
4. **Readable for everyone.** Every text colour pair passes WCAG AA, form fields have 3:1
   borders, focus is always visible, nothing scrolls sideways on a 400px phone.
5. **Plain words.** Buttons say what happens ("Set my preferences", not "Submit").
   Errors say what went wrong and how to fix it. Sentence case everywhere, no all-caps labels.

## 2. Colour system

**Light mode:** a navy frame (sidebar, top bar and home hero in `#14213d`) with gold
`#e2b23c` highlights, a soft grey page (`#e4e7ed`) and grey cards (`#f3f4f7`), so nothing is
white. Red `#c1121f` buttons, purple `#5b2a9e` links, velvet `#7a1f3d` accents. The live
background drifts through lavender `#d3cdf1`, gold `#f2d595` and rose `#ebbccc`
(`components/LiveBackground.jsx`); page text on it stays at 4.9:1 or better.

**Dark mode:** unchanged: deep slate (`#121c21`, cards `#1a282f`) with cream text, crimson
buttons, orange highlights and light green success.

| Role | Light | Dark | Used for |
| --- | --- | --- | --- |
| Frame | navy `#14213d` with light text `#eef1f7` (14:1) | slate | sidebar, top bar, home hero |
| Highlight | gold `#e2b23c` (navy text on gold 8.6:1) | orange `#fb8b24` | active page, today, hero button, eyebrow dot |
| Action | red `#c1121f` (white text 6.4:1) | crimson | main buttons, lectures |
| Links and focus | purple `#5b2a9e` (8:1 on grey cards) | `#ff9aa1` | links, focus ring, tutorials |
| Accent text | velvet `#7a1f3d` (10:1 on grey cards) | `#fdb36f` | today in the timetable, tab counts |
| Text | navy `#1c2541`; muted `#454f63` (6.6:1 on cards, 5.3:1 on the page) | `#fdf0d5` / `#c9bea6` | all text |
| Success / error | `#2f5418` / `#8e0c16` on their tints, always with words | `#b5e48c` / `#ff9aa1` | alerts, badges |
| Form field border | `#6f7a8c` (4.1:1) | 45% cream | inputs, selects |

Gold is never text on grey; it is a fill with navy text, or a mark on navy.
Timetable: lecture = red, tutorial = purple, lab = green, and the type is written in each slot.

### Tonal scales (for new components)

**Navy** (base #14213d)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#f3f4f5` | 1.1:1 |
| 100 | `#e3e4e8` | 1.3:1 |
| 200 | `#c2c5cd` | 1.7:1 |
| 300 | `#959ba8` | 2.8:1 |
| 400 | `#5a6477` | 6.0:1 |
| 500 | `#14213d` | 16.0:1 |
| 600 | `#121e38` | 16.6:1 |
| 700 | `#111b33` | 17.1:1 |
| 800 | `#0f182e` | 17.6:1 |
| 900 | `#0e162a` | 18.0:1 |

**Gold** (base #e2b23c)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#fefbf5` | 1.0:1 |
| 100 | `#fcf6e8` | 1.1:1 |
| 200 | `#f7ebcc` | 1.2:1 |
| 300 | `#f2dca7` | 1.3:1 |
| 400 | `#ebc976` | 1.6:1 |
| 500 | `#e2b23c` | 2.0:1 |
| 600 | `#bb9537` | 2.8:1 |
| 700 | `#997b32` | 4.0:1 |
| 800 | `#76612e` | 6.0:1 |
| 900 | `#584a2a` | 8.6:1 |

**Red** (base #c1121f)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#fcf3f4` | 1.1:1 |
| 100 | `#f8e3e4` | 1.2:1 |
| 200 | `#efc1c5` | 1.6:1 |
| 300 | `#e3949a` | 2.3:1 |
| 400 | `#d45962` | 3.9:1 |
| 500 | `#c1121f` | 6.2:1 |
| 600 | `#a0121f` | 8.1:1 |
| 700 | `#83111f` | 10.2:1 |
| 800 | `#661120` | 12.6:1 |
| 900 | `#4c1120` | 14.9:1 |

**Velvet** (base #7a1f3d)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#f8f4f5` | 1.1:1 |
| 100 | `#efe4e8` | 1.2:1 |
| 200 | `#dcc5cd` | 1.6:1 |
| 300 | `#c39aa8` | 2.5:1 |
| 400 | `#a26277` | 4.6:1 |
| 500 | `#7a1f3d` | 10.0:1 |
| 600 | `#661c38` | 11.7:1 |
| 700 | `#541a33` | 13.4:1 |
| 800 | `#42182e` | 15.0:1 |
| 900 | `#32152a` | 16.5:1 |

**Purple** (base #6a3fb5)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#f8f5fb` | 1.1:1 |
| 100 | `#ede8f6` | 1.2:1 |
| 200 | `#d8cdec` | 1.5:1 |
| 300 | `#bca9de` | 2.1:1 |
| 400 | `#9779cb` | 3.6:1 |
| 500 | `#6a3fb5` | 7.0:1 |
| 600 | `#59379a` | 8.6:1 |
| 700 | `#492f82` | 10.4:1 |
| 800 | `#3a286a` | 12.4:1 |
| 900 | `#2d2156` | 14.3:1 |

**Grey** (base #8a94a6)

| Step | Hex | Contrast with white |
| --- | --- | --- |
| 50 | `#f9fafb` | 1.0:1 |
| 100 | `#f1f2f4` | 1.1:1 |
| 200 | `#e1e3e8` | 1.3:1 |
| 300 | `#cacfd7` | 1.6:1 |
| 400 | `#adb4c1` | 2.1:1 |
| 500 | `#8a94a6` | 3.1:1 |
| 600 | `#737c8e` | 4.2:1 |
| 700 | `#5e6778` | 5.7:1 |
| 800 | `#4a5263` | 7.8:1 |
| 900 | `#384050` | 10.4:1 |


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
| 5 | Page background (every page) | static colour band | Delight, asked for by the team | Always visible | Live WebGL gradient at speed 3 of 100 and half resolution; still under reduced motion; static band if WebGL is missing |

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
