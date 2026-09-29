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
