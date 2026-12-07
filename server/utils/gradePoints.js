// gradePoints.js — turns a letter grade into a number so grades can be averaged
// Used by: controllers/insightsController.js (Coordinator Insights)
//
// German grading scale used at the GUC: 1.0 is the best grade and 5.0 the worst,
// so a LOWER number is better. FA (failed due to absence) counts as a fail (5.0).

export const GRADE_POINTS = Object.freeze({
  'A+': 0.7, A: 1.0, 'A-': 1.3, 'B+': 1.7, B: 2.0, 'B-': 2.3,
  'C+': 2.7, C: 3.0, 'C-': 3.3, 'D+': 3.7, D: 4.0, F: 5.0, FA: 5.0,
});

// -> the number for a letter grade, or null if there is no grade (yet)
export const pointsFor = (grade) => (grade in GRADE_POINTS ? GRADE_POINTS[grade] : null);

// Percentage -> German scale points, using the same bands as the letter grades
// (97+ is A+, 93+ is A ... below 50 is a fail).
const PERCENTAGE_BANDS = [
  [97, 0.7], [93, 1.0], [89, 1.3], [84, 1.7], [80, 2.0], [76, 2.3],
  [72, 2.7], [68, 3.0], [64, 3.3], [60, 3.7], [50, 4.0],
];

export const pointsForPercentage = (score) => {
  for (const [min, points] of PERCENTAGE_BANDS) if (score >= min) return points;
  return 5.0;
};
