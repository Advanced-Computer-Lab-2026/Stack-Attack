# Project context (read fully before doing anything)
Project: University Schedule Management System (GUC). MERN stack: MongoDB+Mongoose, Express, React, Node.
I am Member 5: "Standard Schedules & Swaps". Scope: Requirements 28-39, 49, 116 only.
Do NOT edit files owned by other members (Member 4 owns Term/Course/Offering/Slot models + courseRoutes/courseController; Member 2 owns auth/requireRole). Only import them. If something is missing, tell me instead of inventing it.

My files:
server/models/Schedule.js, server/models/SwapRequest.js, server/models/ScheduleTemplate.js (added by me)
server/routes/scheduleRoutes.js, server/controllers/scheduleController.js
server/routes/swapRoutes.js, server/controllers/swapController.js
client/src/pages/MySchedulePage.jsx, client/src/pages/SwapMarketPage.jsx, client/src/services/scheduleApi.js

Rules:
- Reference other collections by ObjectId (ref), never copy-paste data, EXCEPT when copying a template's slot references into a student's Schedule at assignment time.
- All authorization is enforced on the server with Member 2's auth middleware + requireRole(...). Never trust the client for role, studentId, seats or group.
- Normal Student can only access their own data. Coordinator manages templates.
- Statuses of SwapRequest are exactly: Open, Completed, Withdrawn, Expired.
- Swap deadline = Term.swapDeadline (from Member 4). Past deadline => block action / mark Expired.
- Swap = whole-schedule swap only, between two students with the EXACT same set of course codes and same term, both schedules processed.
- Use async/await, try/catch, consistent JSON errors { message }, proper HTTP codes (400/401/403/404/409).
- Plain JavaScript (CommonJS on server, ES modules on client). Keep code simple and commented; I am a student and must be able to explain every line.
- Output: only the files requested, complete code, no placeholders like "// rest of code".