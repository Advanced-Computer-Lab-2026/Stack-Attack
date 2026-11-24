// people.js — the fixed test accounts loaded by `npm run seed`
//
// Matches the "Evaluation DB" sheet: 10 advising students, 5 advisors,
// 1 coordinator, 1 administrator. Extra accounts that make demos easier:
//  - a second coordinator (Tarek Fawzy)
//  - 1 advisor who is NOT yet in the advising system (to demo Req 11 "add advisor")
//  - 8 normal students (to demo standard schedules and swaps)
// Every account uses the same password: see SEED_PASSWORD in seed.js.

export const staff = [
  { fullName: 'Hany Saleh', email: 'hany.saleh@guc.edu.eg', role: 'admin' },
  { fullName: 'Rania Mahmoud', email: 'rania.mahmoud@guc.edu.eg', role: 'coordinator' },
  // a second coordinator, so two people can act as coordinators in tests and demos
  { fullName: 'Tarek Fawzy', email: 'tarek.fawzy@guc.edu.eg', role: 'coordinator' },

  // key is only used inside the seed to link students to advisors
  { key: 'A1', fullName: 'Dina Fathy', email: 'dina.fathy@guc.edu.eg', role: 'advisor', inAdvisingSystem: true },
  { key: 'A2', fullName: 'Sherif Nagy', email: 'sherif.nagy@guc.edu.eg', role: 'advisor', inAdvisingSystem: true },
  { key: 'A3', fullName: 'Yasmine Adel', email: 'yasmine.adel@guc.edu.eg', role: 'advisor', inAdvisingSystem: true },
  { key: 'A4', fullName: 'Mohamed Ezzat', email: 'mohamed.ezzat@guc.edu.eg', role: 'advisor', inAdvisingSystem: true },
  { key: 'A5', fullName: 'Heba Samy', email: 'heba.samy@guc.edu.eg', role: 'advisor', inAdvisingSystem: true },
  { key: 'A6', fullName: 'Amr Galal', email: 'amr.galal@guc.edu.eg', role: 'advisor', inAdvisingSystem: false },
];

// weak: true gives lower grades, so some students land on probation
export const advisingStudents = [
  { studentId: '52-10234', fullName: 'Omar Khaled Hassan', major: 'CSEN', currentSemester: 9, advisingReason: 'Failed courses', advisor: 'A1', weak: true },
  { studentId: '53-11871', fullName: 'Salma Ahmed Nabil', major: 'DMET', currentSemester: 7, advisingReason: 'Academic probation', advisor: 'A1', weak: true },
  { studentId: '55-20417', fullName: 'Youssef Tarek Mansour', major: 'CSEN', currentSemester: 7, advisingReason: 'Returning from a leave of absence', advisor: 'A2' },
  { studentId: '55-21903', fullName: 'Nour Hisham Adel', major: 'DMET', currentSemester: 5, advisingReason: 'Transfer student', advisor: 'A2' },
  { studentId: '54-18652', fullName: 'Karim Mostafa Fahmy', major: 'CSEN', currentSemester: 6, advisingReason: 'Out of sequence after failed courses', advisor: 'A3' },
  { studentId: '56-30118', fullName: 'Mariam Sherif Lotfy', major: 'CSEN', currentSemester: 5, advisingReason: 'Failed courses', advisor: 'A3', weak: true },
  { studentId: '53-12560', fullName: 'Ahmed Wael Samir', major: 'DMET', currentSemester: 9, advisingReason: 'Failed courses', advisor: 'A4' },
  { studentId: '54-19033', fullName: 'Hassan Ali Ragab', major: 'CSEN', currentSemester: 10, advisingReason: 'Remaining courses before graduation', advisor: 'A5' },
  // no advisor yet: to demo Req 14 (assign an advisor)
  { studentId: '56-31427', fullName: 'Farida Amr Zaki', major: 'DMET', currentSemester: 4, advisingReason: 'Transfer student', advisor: null },
  // inactive account: to demo Req 1 (inactive accounts cannot log in) and Req 10
  { studentId: '55-22784', fullName: 'Laila Magdy Fouad', major: 'CSEN', currentSemester: 7, advisingReason: 'Returning from a leave of absence', advisor: null, isActive: false },
];

export const normalStudents = [
  { studentId: '58-40112', fullName: 'Mostafa Adel Ibrahim', major: 'CSEN', currentSemester: 5 },
  { studentId: '58-40287', fullName: 'Jana Walid Shawky', major: 'CSEN', currentSemester: 5 },
  { studentId: '58-40355', fullName: 'Ziad Hossam Kamal', major: 'CSEN', currentSemester: 5 },
  { studentId: '58-40491', fullName: 'Habiba Tamer Rashad', major: 'CSEN', currentSemester: 5 },
  { studentId: '58-41026', fullName: 'Seif Ayman Morsy', major: 'DMET', currentSemester: 5 },
  { studentId: '58-41173', fullName: 'Malak Essam Helmy', major: 'DMET', currentSemester: 5 },
  { studentId: '57-35208', fullName: 'Adham Yasser Nour', major: 'CSEN', currentSemester: 7 },
  { studentId: '57-35364', fullName: 'Rana Osama Badawy', major: 'CSEN', currentSemester: 7 },
  // Real GUC inbox, so the reset-password code (Req 2) can be shown arriving in the demo
  { studentId: '57-35490', fullName: 'Reem Elmoghazy', major: 'CSEN', currentSemester: 7, email: 'reem.elmoghazy@student.guc.edu.eg' },
];

// Placeholder electives (the sheet asks for 10). Swap in the real
// GUC elective codes/names if your Product Manager gives you a list.
export const electives = [
  { code: 'CSEN 911', name: 'Machine Learning', majors: ['CSEN', 'DMET'], prerequisites: ['CSEN 301', 'MATH 401'] },
  { code: 'CSEN 912', name: 'Cloud Computing', majors: ['CSEN', 'DMET'], prerequisites: ['CSEN 602'] },
  { code: 'CSEN 913', name: 'Natural Language Processing', majors: ['CSEN'], prerequisites: ['CSEN 301'] },
  { code: 'CSEN 914', name: 'Distributed Systems', majors: ['CSEN'], prerequisites: ['CSEN 602'] },
  { code: 'CSEN 915', name: 'Human-Computer Interaction', majors: ['CSEN', 'DMET'], prerequisites: [] },
  { code: 'CSEN 916', name: 'Blockchain Fundamentals', majors: ['CSEN'], prerequisites: ['CSEN 503'] },
  { code: 'DMET 911', name: 'Game Development', majors: ['DMET', 'CSEN'], prerequisites: ['DMET 502'] },
  { code: 'DMET 912', name: 'Augmented and Virtual Reality', majors: ['DMET'], prerequisites: ['DMET 502'] },
  { code: 'DMET 913', name: '3D Modeling and Rendering', majors: ['DMET'], prerequisites: ['DMET 502'] },
  { code: 'DMET 914', name: 'Medical Image Analysis', majors: ['DMET'], prerequisites: ['DMET 603'] },
];

// Semester in which each English/German course is normally taken
// (the sheet only says "semesters 1-4")
export const humaSemesters = {
  'AS 102': 1, 'DE 101': 1, 'SM 101': 2, 'DE 202': 2, 'RPW 401': 3, 'DE 303': 3, 'CPS 402': 4, 'DE 404': 4,
};
