# Stack-Attack — University Schedule Management System

A web platform for the German University in Cairo (GUC) that puts the whole scheduling and advising process in one place: group schedules and swaps for normal students, advising schedules, extra credit hours and their payments, graduation plans and exit exams for advising students, and the coordinator's and administrator's tools around them. Built with the MERN stack for the Advanced Computer Lab course, Winter 2026.

## Motivation

Advising at the GUC still runs largely on paper and e-mail: advisors build schedules by hand, coordinators chase approvals, and students cannot see where their schedule stands. This project replaces that with one system where every step (building a schedule, reviewing it, changing a slot, paying for extra hours, approving a graduation plan) is recorded, visible to the right people, and checked against the faculty's rules automatically.

## Build status

- Sprint 1 and Sprint 2 requirements are implemented on the front end and the back end and are stored in MongoDB.
- The Postman collection in `docs/api-tests/` passes on a freshly seeded database (see [Tests](#tests)).
- Not set up: automated CI, and a production deployment. The app is run locally (see [Installation](#installation)).
- Known limitation: the payment gateway is a sandbox (no real card payments), and e-mails are only sent when SMTP is configured in `server/.env`; otherwise they are printed in the server terminal.

## Code style

- JavaScript (ES modules) on both sides; React function components with hooks on the front end.
- Each file starts with a short header: what it does and its owner (`// Owner: Member N`).
- Back end: `routes/` only map URLs to controllers; logic lives in `controllers/`; every route is protected with `protect` and `requireRole(...)`; errors are thrown as `AppError(message, status)` and wrapped with `asyncHandler`; lists are returned as `{ items, total }`.
- Statuses and fixed lists come from `server/utils/constants.js`; a student's workflow status is only changed through `server/utils/workflow.js`.
- Front end: API calls only in `client/src/services/*Api.js`; colours and spacing only from `client/src/styles/theme.css` (no inline colours); every page has loading, error and empty states.
- Full rules: [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md).

## Screenshots

| | |
|---|---|
| ![Login](docs/screenshots/login.png) | ![Coordinator home](docs/screenshots/coordinator-home.png) |
| Login | Coordinator home |
| ![Pending work](docs/screenshots/pending-work.png) | ![Advising students](docs/screenshots/advising-students.png) |
| Pending-work dashboard | Advisor: advising students |
| ![Student schedule](docs/screenshots/student-schedule.png) | ![Offerings](docs/screenshots/offerings.png) |
| Student: my schedule | Admin: offerings |
| ![Financial records](docs/screenshots/financial-records.png) | ![Graduation review](docs/screenshots/graduation-review.png) |
| Financial records | Graduation plan review |

## Tech/Framework used

| Part | Tools |
|---|---|
| Front end | React 18, React Router 7, Vite 8, Tailwind CSS 4 (with our own `theme.css`), Axios, jsPDF (transcript and payment PDFs), Framer Motion |
| Back end | Node.js, Express 4, Mongoose 8, JSON Web Tokens in an httpOnly cookie, bcryptjs, Nodemailer, Morgan |
| Database | MongoDB (MongoDB Atlas, or a local MongoDB) |
| Integrations | Google Calendar API (OAuth 2.0) for calendar sync; a sandbox payment gateway |
| Testing | Postman / Newman |

## Features

**Everyone**
- Log in with a GUC e-mail, reset the password with a one-time code sent by e-mail, log out (logging out ends the session in every tab), view the profile.
- In-app notifications for every event that concerns you.

**Normal students**
- See the assigned group schedule as a weekly timetable, the courses and their details, and print it.
- Request a whole-group swap; students in the requested groups are notified and one of them can accept it.

**Advising students**
- Enter scheduling preferences, review the advising schedule and ask for slot changes before it is processed.
- Academic history and transcript (PDF), wallet, extra-hours requests: pay now (wallet or sandbox gateway) or add the amount to the next installment, with receipts and confirmations.
- Exit-exam requests and the accepted graduation plan; sync the processed schedule to Google Calendar.

**Advisors**
- List, search and filter all advising students, with each student's workflow status and blocking step.
- Build the advising schedule: mandatory courses, other eligible courses, lecture / tutorial / lab slots with remaining capacity, a full validation report, Ready for Student Review, process and reopen (with a reason).
- Request extra credit hours, mandatory-course removals and the bachelor project; decide slot-change requests; build and submit graduation plans and exit-exam requests.

**Coordinators**
- Student directory with search and filters, advisor management and assignment, group schedules, a pending-work dashboard.
- Decide extra-hours, mandatory-removal, slot-change, graduation-plan and exit-exam requests.
- Schedule activity history (with schedule versions) and financial records: search, filter, export to CSV, refund a paid charge or cancel a deferred one.

**Administrators**
- Terms and the course catalogue (including CSV import), offerings with their slots (day, time, room, capacity, remaining seats), copying offerings from a previous term, publishing.
- Activate or deactivate accounts; activity history and financial records.

## Code examples

Every student status change goes through one helper, which also fills in who the student is waiting for:

```js
// server/utils/workflow.js
import { setWorkflowStatus } from '../utils/workflow.js';

await setWorkflowStatus(student, 'Ready for Student Review');
// -> workflowStatus = 'Ready for Student Review'
//    blockingStep   = 'Student must review the schedule'
```

A protected route, with the error and list conventions:

```js
// server/routes/paymentRoutes.js
const financeStaff = [protect, requireRole(ROLES.COORDINATOR, ROLES.ADMIN)];
router.get('/records', ...financeStaff, asyncHandler(listFinancialRecords));

// server/controllers/paymentController.js
const payment = await Payment.findById(req.params.id);
if (!payment) throw new AppError('Financial record not found', 404);
```

Calling the API from a page:

```js
// client/src/services/paymentApi.js
export const listFinancialRecords = (params) => api.get('/payments/records', { params }).then((r) => r.data);

// in a page
const { items, total } = await listFinancialRecords({ status: 'Paid' });
```

## Installation

Requirements: Node.js 18 or newer, and a MongoDB database (MongoDB Atlas, or a local MongoDB started as a replica set).

```bash
git clone https://github.com/Advanced-Computer-Lab-2026/Stack-Attack.git
cd Stack-Attack

cd server
npm install
cp .env.example .env        # Windows: copy .env.example .env   — then fill it in (below)
npm run seed                # loads the evaluation data (deletes everything in that database first)
npm run dev                 # API on http://localhost:5000

# in a second terminal
cd client
npm install
npm run dev                 # website on http://localhost:5173
```

### Environment variables (`server/.env`)

Never commit `.env`. These are the names only; ask the team for the shared values.

| Variable | What it is |
|---|---|
| `PORT` | Port of the API (default `5000`) |
| `CLIENT_URL` | Address of the website, for CORS (default `http://localhost:5173`) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Secret used to sign login tokens, and how long a login lasts (`1d`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Mail server for OTP, advisor and probation e-mails. Leave `SMTP_HOST` empty to print e-mails in the terminal instead |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google Calendar sync (optional). The Google accounts used must be added as test users in the Google Cloud console |
| `CALENDAR_TOKEN_KEY` | Optional key (64 hex characters) to encrypt calendar tokens |

### Seeding and test accounts

`npm run seed` rebuilds the evaluation database: the MET and DMET curriculum with 10 electives, 3 terms, 49 published offerings, 6 group schedules, 9 staff members, 10 advising and 9 normal students, academic records, slot-change, extra-hours and payment records, mandatory-course removal requests (pending, approved and rejected), graduation plans, an exit-exam request and activity history. Every account uses the password **`Password123!`**.

| Role | E-mail |
|---|---|
| Administrator | hany.saleh@guc.edu.eg |
| Coordinators | rania.mahmoud@guc.edu.eg, tarek.fawzy@guc.edu.eg |
| Advisors | dina.fathy, sherif.nagy, yasmine.adel, mohamed.ezzat, heba.samy @guc.edu.eg (amr.galal@guc.edu.eg is not in the advising system yet) |
| Advising students | omar.hassan, salma.nabil, youssef.mansour, nour.adel, karim.fahmy, mariam.lotfy, ahmed.samir, hassan.ragab, farida.zaki, laila.fouad (deactivated) @student.guc.edu.eg |
| Normal students | mostafa.ibrahim, jana.shawky, ziad.kamal, habiba.rashad, seif.morsy, malak.helmy, adham.nour, rana.badawy, reem.elmoghazy @student.guc.edu.eg |

`npm run seed` prints the full list with each student's ID, major and semester.

## API references

Base URL: `http://localhost:5000/api`. Log in with `POST /api/auth/login` (`{ "email", "password" }`); the server sets an httpOnly cookie that is sent with every later request. Lists return `{ items, total }`, errors return `{ message }` with the status code (400 bad input, 401 not logged in, 403 not allowed, 404 not found, 409 conflict).

#### Academic records — `/api/academic`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/academic/history/:studentId` | student, advisor, coordinator |
| GET | `/api/academic/transcript/:studentId` | student, advisor, coordinator |
| GET | `/api/academic/mandatory-courses/:studentId` | advisor, coordinator |

#### Activity history — `/api/activity`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/activity` | coordinator, admin |
| GET | `/api/activity/actions` | coordinator, admin |
| GET | `/api/activity/export` | coordinator, admin |

#### Advising — `/api/advising`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/advising/students` | advisor, coordinator |
| GET | `/api/advising/filters` | advisor, coordinator |
| GET | `/api/advising/students/:studentId` | advisor, coordinator |
| GET | `/api/advising/students/:studentId/preferences/options` | student |
| PUT | `/api/advising/students/:studentId/preferences` | student |
| GET | `/api/advising/students/:studentId/preferences` | student, advisor, coordinator |
| GET | `/api/advising/students/:studentId/draft` | advisor, coordinator |
| POST | `/api/advising/students/:studentId/draft` | advisor, coordinator |
| GET | `/api/advising/students/:studentId/draft/mandatory` | advisor, coordinator |
| PUT | `/api/advising/students/:studentId/draft/mandatory` | advisor, coordinator |
| GET | `/api/advising/students/:studentId/draft/courses` | advisor, coordinator |
| POST | `/api/advising/students/:studentId/draft/courses` | advisor, coordinator |
| DELETE | `/api/advising/students/:studentId/draft/courses/:courseId` | advisor, coordinator |
| POST | `/api/advising/students/:studentId/draft/save` | advisor, coordinator |
| GET | `/api/advising/students/:studentId/draft/validation` | advisor, coordinator |
| GET | `/api/advising/students/:studentId/draft/next-steps` | advisor, coordinator |
| POST | `/api/advising/students/:studentId/draft/ready` | advisor, coordinator |
| POST | `/api/advising/students/:studentId/draft/process` | advisor, coordinator |
| POST | `/api/advising/students/:studentId/draft/reopen` | advisor, coordinator |

#### Advising slot assignment — `/api/advising`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/advising/students/:studentId/draft/courses/:courseId/slots` | advisor, coordinator |
| POST | `/api/advising/students/:studentId/draft/courses/:courseId/slots` | advisor, coordinator |
| PUT | `/api/advising/students/:studentId/draft/courses/:courseId/slots` | advisor, coordinator |
| DELETE | `/api/advising/students/:studentId/draft/courses/:courseId/slots/:slotId` | advisor, coordinator |

#### Advisors — `/api/advisors`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/advisors/mine` | student |
| GET | `/api/advisors/lookup?email=` | coordinator |
| PATCH | `/api/advisors/assign` | coordinator |
| POST | `/api/advisors` | coordinator |
| DELETE | `/api/advisors/:email` | coordinator |

#### Calendar sync — `/api/calendar`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/calendar` | student |
| GET | `/api/calendar/google/connect` | student |
| GET | `/api/calendar/google/callback` | anyone |
| POST | `/api/calendar/google/sync` | student |
| DELETE | `/api/calendar/google` | student |

#### Extra hours — `/api/extra-hours`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/extra-hours/me` | student |
| POST | `/api/extra-hours/me/:requestId/wallet` | student |
| POST | `/api/extra-hours/me/:requestId/gateway` | student |
| POST | `/api/extra-hours/me/:requestId/defer` | student |
| GET | `/api/extra-hours/me/payments` | student |
| GET | `/api/extra-hours/me/payments/:paymentId` | student |
| GET | `/api/extra-hours/me/payments/:paymentId/document` | student |
| POST | `/api/extra-hours/me/payments/:paymentId/result` | student |
| GET | `/api/extra-hours` | coordinator |
| GET | `/api/extra-hours/filters` | coordinator |
| PATCH | `/api/extra-hours/:requestId/decision` | coordinator |
| GET | `/api/extra-hours/students/:studentId/overview` | advisor, coordinator, admin |
| GET | `/api/extra-hours/students/:studentId/bachelor` | advisor, coordinator |
| PUT | `/api/extra-hours/students/:studentId/bachelor` | advisor, coordinator |
| DELETE | `/api/extra-hours/students/:studentId/bachelor` | advisor, coordinator |
| GET | `/api/extra-hours/students/:studentId/options` | advisor, coordinator |
| GET | `/api/extra-hours/students/:studentId` | advisor, coordinator |
| POST | `/api/extra-hours/students/:studentId` | advisor |
| PATCH | `/api/extra-hours/:requestId/withdraw` | advisor |

#### Graduation plans and exit exams — `/api/graduation`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/graduation/students/:studentId/planning-info` | advisor |
| POST | `/api/graduation/students/:studentId/plans` | advisor |
| PATCH | `/api/graduation/plans/:id` | advisor |
| DELETE | `/api/graduation/plans/:id` | advisor |
| POST | `/api/graduation/plans/:id/submit` | advisor |
| GET | `/api/graduation/plans/:id` | advisor, coordinator |
| GET | `/api/graduation/plans` | advisor, coordinator |
| PATCH | `/api/graduation/plans/:id/decision` | coordinator |
| GET | `/api/graduation/my-plan` | student |
| POST | `/api/graduation/students/:studentId/exit-exams` | advisor |
| GET | `/api/graduation/exit-exams/mine` | student |
| GET | `/api/graduation/exit-exams` | advisor, coordinator |
| PATCH | `/api/graduation/exit-exams/:id/decision` | coordinator |

#### Group schedules and student schedules — `/api/schedules`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/schedules/templates` | coordinator |
| GET | `/api/schedules/templates/:id` | coordinator |
| POST | `/api/schedules/templates` | coordinator |
| PATCH | `/api/schedules/templates/:id` | coordinator |
| POST | `/api/schedules/assign` | coordinator |
| GET | `/api/schedules/student/:studentId` | advisor, coordinator, admin |
| GET | `/api/schedules/me` | student |
| GET | `/api/schedules/me/print` | student |
| GET | `/api/schedules/me/courses` | student |
| GET | `/api/schedules/me/courses/:courseId` | student |
| GET | `/api/schedules/swap-groups` | student |

#### Group swaps — `/api/swaps`

| Method | Route | Who can call it |
|---|---|---|
| POST | `/api/swaps` | student |
| GET | `/api/swaps/open` | student |
| GET | `/api/swaps/mine` | student |
| POST | `/api/swaps/:id/complete` | student |
| PATCH | `/api/swaps/:id/withdraw` | student |

#### Login and accounts — `/api/auth`

| Method | Route | Who can call it |
|---|---|---|
| POST | `/api/auth/login` | anyone |
| POST | `/api/auth/forgot-password` | anyone |
| POST | `/api/auth/reset-password` | anyone |
| POST | `/api/auth/logout` | logged in |
| GET | `/api/auth/me` | logged in |
| PATCH | `/api/auth/users/:id/active` | admin |

#### Notifications — `/api/notifications`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/notifications/me` | logged in |
| PATCH | `/api/notifications/read-all` | logged in |
| PATCH | `/api/notifications/:id/read` | logged in |
| POST | `/api/notifications/probation-warnings` | coordinator, admin |
| POST | `/api/notifications/advising-reminders` | coordinator |

#### Pending-work dashboard — `/api/dashboard`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/dashboard` | coordinator |

#### Slot changes and mandatory-course removals — `/api/requests`

| Method | Route | Who can call it |
|---|---|---|
| POST | `/api/requests/slot-changes` | student |
| GET | `/api/requests/slot-changes/my-slots` | student |
| GET | `/api/requests/slot-changes/mine` | student |
| PATCH | `/api/requests/slot-changes/:id/withdraw` | student |
| GET | `/api/requests/slot-changes` | advisor, coordinator |
| GET | `/api/requests/slot-changes/:id` | advisor, coordinator |
| GET | `/api/requests/slot-changes/:id/alternatives` | advisor, coordinator |
| PATCH | `/api/requests/slot-changes/:id/decision` | advisor, coordinator |
| POST | `/api/requests/mandatory-removals/students/:studentId` | advisor |
| GET | `/api/requests/mandatory-removals/students/:studentId` | advisor, coordinator |
| GET | `/api/requests/mandatory-removals` | coordinator |
| GET | `/api/requests/mandatory-removals/:id` | coordinator |
| PATCH | `/api/requests/mandatory-removals/:id/decision` | coordinator |

#### Students — `/api/students`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/students` | admin, coordinator |
| GET | `/api/students/:id` | admin, coordinator |

#### Terms, courses and offerings — `/api`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/terms` | admin, coordinator, advisor |
| POST | `/api/terms` | admin |
| PATCH | `/api/terms/:id` | admin |
| POST | `/api/courses/import` | admin |
| GET | `/api/courses` | admin, coordinator, advisor |
| POST | `/api/courses` | admin |
| GET | `/api/courses/:id` | admin, coordinator, advisor |
| PATCH | `/api/courses/:id` | admin |
| DELETE | `/api/courses/:id` | admin |
| PATCH | `/api/offerings/publish` | admin |
| POST | `/api/offerings/duplicate` | admin |
| GET | `/api/offerings` | admin, coordinator, advisor |
| POST | `/api/offerings` | admin |
| GET | `/api/offerings/:id` | admin, coordinator, advisor |
| PATCH | `/api/offerings/:id` | admin |
| DELETE | `/api/offerings/:id` | admin |
| POST | `/api/offerings/:id/slots` | admin |
| PATCH | `/api/offerings/:id/slots/:slotId` | admin |
| DELETE | `/api/offerings/:id/slots/:slotId` | admin |

#### Wallet and financial records — `/api/payments`

| Method | Route | Who can call it |
|---|---|---|
| GET | `/api/payments/wallet/me` | student |
| GET | `/api/payments/records` | coordinator, admin |
| GET | `/api/payments/records/export` | coordinator, admin |
| GET | `/api/payments/records/:id` | coordinator, admin |
| PATCH | `/api/payments/records/:id/reversal` | coordinator, admin |

## Tests

The API is tested with Postman. The collection is [`docs/api-tests/Stack-Attack.postman_collection.json`](docs/api-tests/Stack-Attack.postman_collection.json): one folder per member plus a folder for the Sprint 2 fixes, 324 requests and 519 checks.

1. `cd server && npm run seed`, then `npm run dev`. Start the website too (`cd client && npm run dev`): one Google Calendar test checks the redirect back to it.
2. In Postman: **Import** the collection, open it, click **Run** and run every folder in order (each folder logs in first). The base URL is the `baseUrl` collection variable.
3. Run `npm run seed` again before the next full run.

From a terminal: `npx newman run docs/api-tests/Stack-Attack.postman_collection.json`.

Some of the checks:

| Test | Request | Expected |
|---|---|---|
| An inactive account cannot log in (Req 1) | `POST /api/auth/login` | 403 |
| After logout the session is gone (Req 3) | `GET /api/auth/me` | 401 |
| A student cannot list all students | `GET /api/students` | 403 |
| Moving a slot onto another course of the same group is refused (Req 25) | `PATCH /api/offerings/:id/slots/:slotId` | 409 |
| A seeded advising schedule can be processed, reopened and processed again (Req 81-82) | `POST /api/advising/students/:id/draft/process` | 200, history shows v1, v2 |
| A paid charge cannot be refunded twice (Req 102) | `PATCH /api/payments/records/:id/reversal` | 409 |
| A rejected graduation plan is hidden from the coordinator (Req 110, 113) | `GET /api/graduation/plans` | not listed |

## How to use

1. Start the API and the website (see [Installation](#installation)) and open http://localhost:5173.
2. Log in with one of the seeded accounts. The menu on the left only shows the pages of your role.
3. Typical flows to try:
   - **Coordinator**: Home → Pending work to see who is waiting for what; Students → pick a student for details and schedule history; Extra hours / Graduation plans to decide requests; Financial records to refund or cancel a charge.
   - **Advisor** (e.g. sherif.nagy): Advising students → open Youssef or Nour → review the schedule, decide the slot-change request, process it.
   - **Advising student** (e.g. youssef.mansour): My schedule, My slot changes, Extra hours, Wallet, My graduation plan.
   - **Normal student** (e.g. mostafa.ibrahim): My schedule → Group swaps.
   - **Administrator**: Terms & courses, Offerings (edit a slot, see remaining seats).

## Contribute

1. `git switch main && git pull`, then create a branch: `git switch -c feature/<short-name>`.
2. Follow [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md); mark new files with `// Owner: ...`.
3. Run `npm run seed`, test your change in the browser, and add Postman checks for new endpoints.
4. Push the branch and open a pull request into `main`; another member reviews it before it is merged (merge commit, never a force push).

## Credits

Team Stack-Attack, GUC Advanced Computer Lab, Winter 2026:

| Member | Area |
|---|---|
| Reem | Scrum master, integration, seed, academic records, notifications, dashboard, activity history, Sprint 2 frontend |
| Nadeen | Login and accounts, bachelor project, mandatory-course removals, slot changes by advisors |
| Razan | Student and advisor admin, advising overview, extra hours and payments |
| Omar | Terms, courses, offerings, slot-change requests, calendar sync |
| Hassan | Group schedules, swaps, graduation plans and exit exams |
| Hana | Advising builder: drafts, courses, credit hours, validation, processing |
| Ali | Wallet, financial records, graduation-plan review |

Thanks to the course team for the requirements and evaluations. Also used: the GUC MET and DMET curriculum sheet, the React, Express, Mongoose and Vite documentation, MongoDB Atlas, the Google Calendar API documentation, and the Fraunces, Manrope, Public Sans and Schibsted Grotesk fonts (SIL Open Font License).

## License

Released under the [MIT License](https://opensource.org/license/mit). Third-party packages and fonts keep their own licenses (MIT, Apache 2.0 or SIL Open Font License, as listed in each package).
