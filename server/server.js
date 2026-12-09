// server.js — starts Express, connects the DB, mounts every route
// Owner: Whole team (shared)
//
// To add your feature: write your routes in routes/<yourFile>.js
// (they are already mounted below), your logic in controllers/, and
// test with Postman before touching the front end.

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';

import connectDB from './config/db.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import startJobs from './utils/jobs.js';

import authRoutes from './routes/authRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
import advisorRoutes from './routes/advisorRoutes.js';
import courseRoutes from './routes/courseRoutes.js';
import scheduleRoutes from './routes/scheduleRoutes.js';
import swapRoutes from './routes/swapRoutes.js';
import advisingRoutes from './routes/advisingRoutes.js';
import slotAssignmentRoutes from './routes/slotAssignmentRoutes.js'; // Req 75-78
import requestRoutes from './routes/requestRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import extraHoursRoutes from './routes/extraHoursRoutes.js'; // Member 3: Req 59, 83-88, 95-96
import graduationRoutes from './routes/graduationRoutes.js';
import academicRoutes from './routes/academicRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import activityRoutes from './routes/activityRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import plannerRoutes from './routes/plannerRoutes.js';
import insightsRoutes from './routes/insightsRoutes.js';
import riskRoutes from './routes/riskRoutes.js'; // Sprint 3: early-warning system (Member 3)
import coverRoutes from './routes/coverRoutes.js'; // Sprint 3: advisor cover (Member 3)
import calendarRoutes from './routes/calendarRoutes.js'; // Req 116

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

// Quick check that the server is up: GET http://localhost:5000/api/health
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/advisors', advisorRoutes);
app.use('/api', courseRoutes); // defines /api/terms, /api/courses, /api/offerings
app.use('/api/schedules', scheduleRoutes);
app.use('/api/swaps', swapRoutes);
app.use('/api/advising', advisingRoutes);
app.use('/api/advising', slotAssignmentRoutes); // Req 75-78: the slots of an advising draft
app.use('/api/requests', requestRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/extra-hours', extraHoursRoutes);
app.use('/api/graduation', graduationRoutes);
app.use('/api/academic', academicRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/dashboard', dashboardRoutes); // Req 122
app.use('/api/planner', plannerRoutes); // What-if planner
app.use('/api/insights', insightsRoutes); // Coordinator Insights
app.use('/api/risk', riskRoutes); // Sprint 3: early-warning system
app.use('/api/cover', coverRoutes); // Sprint 3: advisor cover
app.use('/api/calendar', calendarRoutes); // Req 116

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  startJobs(); // daily background tasks, e.g. Req 118 probation warnings (utils/jobs.js)
});

export default app;
