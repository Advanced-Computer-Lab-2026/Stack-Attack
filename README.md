# Stack-Attack

University Schedule Management System, built with the MERN stack for the GUC Advanced Computer Lab (Winter 2026).

> This README will be completed with the required template in Sprint 2.
> For now: see [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md) for how to run the project
> and [`docs/SPRINT1.md`](docs/SPRINT1.md) for the Sprint 1 plan.

## Quick start

Requirements: Node.js 18+, a MongoDB database (MongoDB Atlas or local).

```bash
cd server
npm install
cp .env.example .env      # Windows: copy .env.example .env  — then set MONGO_URI
npm run seed              # loads the evaluation data (password for all accounts: Password123!)
npm run dev               # http://localhost:5000

cd ../client
npm install
npm run dev               # http://localhost:5173
```

## API tests (Postman)

All Sprint 1 API tests are saved in [`docs/api-tests/Stack-Attack.postman_collection.json`](docs/api-tests/Stack-Attack.postman_collection.json):
76 requests and 95 checks, with one folder per member.

How to run them:

1. Run `npm run seed`, then start the server (`npm run dev` in `server/`).
2. In Postman, go to **Import** and choose the collection file.
3. Open the collection, click **Run**, and run every folder in order. Each folder logs in first.
   The base URL is the `baseUrl` collection variable (`http://localhost:5000/api`).
4. Run `npm run seed` again before the next full run (it creates group 9).

Some of the tests:

| # | Test | Request | Expected |
|---|---|---|---|
| 1 | Req 1: inactive account cannot log in | `POST /api/auth/login` | 403 |
| 2 | Req 3: after logout the session is gone | `GET /api/auth/me` | 401 |
| 3 | Req 11: adding the same advisor twice fails | `POST /api/advisors` | 400 |
| 4 | Req 14: assign an advisor to an advising student | `PATCH /api/advisors/assign` | 200 |
| 5 | Req 19: add a course | `POST /api/courses` | 201 |
| 6 | Req 30: assign a student to a group schedule | `POST /api/schedules/assign` | 200 |
| 7 | Req 34: advising students cannot swap groups | `GET /api/schedules/swap-groups` | 403 |
| 8 | Req 57: advising student's preference options | `GET /api/advising/students/me/preferences/options` | 200 |
| 9 | Req 89: student wallet | `GET /api/payments/wallet/me` | 200 |
| 10 | Security: a student cannot list all students | `GET /api/students` | 403 |
