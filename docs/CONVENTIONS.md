# How we work

Read this once before your first commit.

## Git workflow

```
git switch main
git pull
git switch -c feature/<short-name>        # e.g. feature/course-catalogue
# ... work, commit often ...
git push -u origin feature/<short-name>
# open a Pull Request into main on GitHub, ask one teammate to review
```

- **One branch per feature**, not per person. Keep branches small and merge often.
- **Never** `git push --force`, never rebase shared branches, never commit to `main` directly.
- Before opening a PR: `git switch main && git pull && git switch - && git merge main`, fix conflicts, test again.
- Commit messages say what changed: `Add course search by code and name`, not `update` or `fix`.
- Every member needs **at least 3 meaningful commits per sprint** (the PMs check). One-line changes don't count.
- Confused by git? Run `git status`, copy the output, and ask. Don't run commands you don't understand.
- **Save your AI chats** as you go. We submit them at the end.

## Running the project

```
# once
cd server && npm install && copy .env.example .env    # then fill in MONGO_URI
cd ../client && npm install

# every time (two terminals)
cd server && npm run dev        # API on http://localhost:5000
cd client && npm run dev        # site on http://localhost:5173

# reset the database to the evaluation data (deletes everything!)
cd server && npm run seed

# a login token for Postman, before the real login exists
cd server && npm run token -- rania.mahmoud@guc.edu.eg
```

All seeded accounts use the password **`Password123!`**. `npm run seed` prints the full list.

## Back end

- Folders: `models/` (schemas), `routes/` (URLs), `controllers/` (logic). Keep logic out of route files.
- URLs are plural nouns under `/api`: `GET /api/courses`, `POST /api/courses`, `PATCH /api/courses/:id`, `DELETE /api/courses/:id`.
- Protect every route: `protect` (logged in) + `requireRole('admin', ...)` (allowed roles).
  Also check **ownership** in the controller: a student may only see *their own* things.
- Wrap every controller in `asyncHandler(...)` and reject bad requests with `throw new AppError('message', status)`.
  Status codes: 400 bad input · 401 not logged in · 403 not allowed · 404 not found · 409 duplicate / conflict.
- Responses:
  - a list: `{ items: [...], total }`
  - one thing: the object itself
  - errors (automatic): `{ message }`
- Use the lists in `utils/constants.js` (roles, statuses, days, slot times) instead of typing strings.
- A student's workflow status changes **only** through `utils/workflow.js`.
- Emails go through `utils/sendEmail.js`, in-app notifications through `utils/notify.js`.
- **Don't change another member's model without telling them.** Models are shared contracts.
  Adding a field is usually fine. Renaming or removing one breaks other people's code.

## Front end

- Add pages in `pages/` and register them in `routes.jsx` (roles + navbar label). Don't edit `App.jsx`.
- API calls live in `services/<area>Api.js` and use `api` from `services/api.js`, never raw `axios` or `fetch`.
- Use the shared `Button`, `FormInput` and `Table` components and the classes in `theme.css`
  (`.card`, `.page-header`, `.grid-2`, `.badge-*`, `.alert-*`). **No inline colours or custom fonts.**
  UI is graded on consistency in Sprint 2.
- Every page handles three states: loading, error (show `getErrorMessage(err)`), and empty ("No courses yet").
- Every page has a way back (breadcrumb, Back or Cancel button). The PMs deduct marks for relying on the browser's back button.
- Confirm before destructive actions (delete, deactivate, remove advisor).

## Naming

| Thing | Style | Example |
|---|---|---|
| React components & pages | PascalCase | `CourseCataloguePage.jsx` |
| variables, functions | camelCase | `getCourses`, `isPublished` |
| model files | PascalCase, singular | `Course.js` |
| route URLs | lowercase, plural, hyphens | `/api/schedule-templates` |
| constants | UPPER_SNAKE | `SLOT_TIMES` |
