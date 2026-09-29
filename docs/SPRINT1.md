# Sprint 1 plan

**Deadline: Saturday 10 October 2026, 11:59 pm.** 46 requirements, 121 marks.
Grading is all-or-nothing per requirement: it must work on the front end, the back end
**and** show in the database. We may push at most **5** requirements to Sprint 2.

## Who does what

| Member | Area | Sprint 1 requirements | Marks |
|---|---|---|---|
| 1 (Scrum Master) | Scrum & Integration | Foundation, seed script, merging, reports · **5** notifications · **13** advisor emails | 7 |
| 2 | Login & Accounts | **1** login · **2** reset password (OTP) · **3** logout · **4** profile · **10** activate/deactivate | 22 |
| 3 | Student & Advisor Admin | **6–9** student list, search, filter, details · **11–12** add/remove advisor · **14** assign advisor · **15** "my advisor" | 24 |
| 4 | Terms, Courses & Offerings | **16–17** terms · **18–21** course catalogue · **22, 23, 25, 26, 27** offerings & slots | 22 |
| 5 | Schedules & Swaps | **28–30** group schedules · **31–33** my schedule & courses · **34** eligible swap groups · **49** print | 19 |
| 6 | Advising Builder | **50–53** advising-student list, search, filter, details · **57–58** preferences · **61** mandatory courses | 14 |
| 7 | Requests, Payments & Graduation | **54–56** academic history, transcript, PDF · **89** wallet · **128** CSV course import | 13 |

Your files are marked `// Owner: Member N` at the top. Each page already has its
to-do list on screen. Req 24 (duplicate offerings) is Sprint 2.

## Order of work

| Date | What |
|---|---|
| Tue 29 Sep – Wed 30 Sep | Foundation merged to `main` (Member 1). Everyone: install, run the seed, read your requirements **including the "Extra comments" column**. |
| **Thu 1 Oct** | **Member 2: login + `GET /api/auth/me` merged** (everyone's pages need it). Report 1 due. |
| Thu 1 – Mon 5 Oct | Everyone builds: back-end route → test in Postman → front end → check the database. Merge each requirement when it works; don't wait until the end. |
| **Tue 6 Oct** | Status check. Complaints deadline 11:59 pm. We decide which (up to 5) requirements to push to Sprint 2. |
| **Wed 7 Oct** | **Feature freeze.** Only merging and bug fixes from here on. |
| Thu 8 Oct | Report 2. Full team test of every requirement on `main`. |
| Fri 9 Oct | Dry run on ONE laptop: fresh clone → `npm install` → `npm run seed` → go through all 46 requirements. |
| Sat 10 Oct | Buffer only. |

**Dependencies to watch:**
- Member 5's group schedules use offerings. The seed already has 49 published offerings, so you don't need to wait for Member 4.
- Member 3's "add advisor" email (Req 13) uses `utils/sendEmail.js`. Member 1 owns the email content.
- Member 7's CSV import writes to the same `Course` model as Member 4. Agree on field names together.

## Definition of done (for every requirement)

1. The back-end route works in Postman, **and you saved the request** in the team Postman collection (the README needs ≥ 5 tests).
2. The front end works for the right roles only (a student can't open admin pages, and the API also refuses).
3. The change is visible in MongoDB.
4. The rules in the sheet's "Extra comments" column are enforced on the **server**, not only in the UI.
5. Errors are shown to the user nicely (use `getErrorMessage(err)`), never a blank screen.
6. Merged into `main` through a reviewed pull request.

## If we must push requirements to Sprint 2

Good candidates (nothing else in Sprint 1 depends on them): **128** CSV import, **56** transcript PDF,
**49** print schedule, **13** advisor email, **55** transcript by year. Pushed requirements still have
to be finished in Sprint 2.
