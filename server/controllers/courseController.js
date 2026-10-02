import Course from '../models/Course.js';
import Term from '../models/Term.js';
import Offering from '../models/Offering.js';
import { AppError } from '../middleware/errorHandler.js';

export async function getAllTerms(req, res) {
  const items = await Term.find().sort({ createdAt: -1 });
  res.json({ items, total: items.length });
}

export async function createTerm(req, res) {
  const term = await Term.create(req.body);
  res.status(201).json(term);
}

export async function updateTerm(req, res) {
  const term = await Term.findById(req.params.id);
  if (!term) throw new AppError('Term not found', 404);

  term.set(req.body);
  await term.save();
  res.json(term);
}

export async function getAllCourses(req, res) {
  const items = await Course.find().sort({ code: 1 });
  res.json({ items, total: items.length });
}

export async function getCourseById(req, res) {
  const course = await Course.findById(req.params.id);
  if (!course) throw new AppError('Course not found', 404);
  res.json(course);
}

export async function createCourse(req, res) {
  const course = await Course.create(req.body);
  res.status(201).json(course);
}

export async function updateCourse(req, res) {
  const course = await Course.findById(req.params.id);
  if (!course) throw new AppError('Course not found', 404);

  course.set(req.body);
  await course.save();
  res.json(course);
}

export async function deleteCourse(req, res) {
  const course = await Course.findById(req.params.id);
  if (!course) throw new AppError('Course not found', 404);

  if (await Offering.exists({ course: course._id })) {
    throw new AppError('This course has offerings. Delete them first.', 409);
  }

  await course.deleteOne();
  res.json({ message: 'Course deleted' });
}
