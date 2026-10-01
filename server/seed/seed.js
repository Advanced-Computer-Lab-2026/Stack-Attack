async function seedAcademicRecords(students, specs, coursesByCode, currentTerm) {
  const records = [];
  for (let i = 0; i < students.length; i += 1) {
    const student = students[i];
    const spec = specs[i];
    const rand = rng(Number(student.studentId.replace('-', '')));
    const pool = spec.weak ? WEAK : STRONG;
    const failChance = spec.weak ? 0.08 : 0.03;

    let points = 0;
    let hoursForGpa = 0;
    let completedHours = 0;
    let failedAny = false;

    const pastCourses = [];
    for (const raw of curriculum) {
      const course = coursesByCode.get(raw.code);
      const sem = semesterOf(raw, student.major);
      if (!sem) continue;
      if (sem < student.currentSemester) {
        pastCourses.push({ course, sem });
      } else if (sem === student.currentSemester) {
        records.push({
          student: student._id,
          course: course._id,
          academicYear: currentTerm.academicYear,
          term: currentTerm.season,
          grade: null,
          status: 'current',
        });
      }
    }

    pastCourses.forEach(({ course, sem }, idx) => {
      const forceFail = spec.advisingReason === 'Failed courses' && !failedAny && idx === pastCourses.length - 3;
      let grade;
      let status;
      const r = rand();
      if (forceFail || r < failChance) {
        grade = 'F';
        status = 'failed';
        failedAny = true;
      } else if (r < failChance + 0.015) {
        grade = 'FA';
        status = 'unattended';
        failedAny = true;
      } else {
        grade = pick(rand, pool);
        status = 'passed';
      }

      const { academicYear, term } = termOfPastSemester(student.currentSemester - sem);
      records.push({
        student: student._id,
        course: course._id,
        academicYear: academicYear,
        term: term,
        grade: grade,
        status: status
      });

      points += GRADE_POINTS[grade] * course.creditHours;
      hoursForGpa += course.creditHours;
      if (status === 'passed') completedHours += course.creditHours;
    });

    if (hoursForGpa > 0) {
      student.gpa = Math.round((points / hoursForGpa) * 100) / 100;
      student.completedHours = completedHours;
      student.academicStanding = student.gpa > 3.3 ? 'Probation' : 'Good Standing';
      student.consecutiveProbationSemesters = student.academicStanding === 'Probation' ? (spec.weak ? 2 : 1) : 0;
      await student.save();
    }
  }
  await AcademicRecord.insertMany(records);
  return records.length;
}
