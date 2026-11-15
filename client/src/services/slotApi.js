// slotApi.js — the slots of a course in an advising draft (Req 75-78)
// Owner: Member 2 (back end), pages by Member 1
//
// Every function returns the response body. Show errors with getErrorMessage(err).
// The server always works on WHOLE groups: give any one slot of a group and all its sessions are used.

import api from './api';

const base = (studentId, courseId) => `/advising/students/${studentId}/draft/courses/${courseId}/slots`;

// Req 75 -> { course, draft: { status, editable }, progress: { lecture: { required, assigned, complete } ... },
//             groupsByType: { lecture: [{ groupNumber, slots, remainingCapacity, isFull, assignedToStudent, clashesWithSchedule }] } }
export const getCourseSlots = (studentId, courseId) => api.get(base(studentId, courseId)).then((r) => r.data);
// Req 76: assign a group of each type given (one slot id per group is enough)
export const assignSlots = (studentId, courseId, slotIds) =>
  api.post(base(studentId, courseId), { slotIds }).then((r) => r.data);
// Req 77: move from the group of oldSlotId to the group of newSlotId (same type)
export const changeSlot = (studentId, courseId, oldSlotId, newSlotId) =>
  api.put(base(studentId, courseId), { oldSlotId, newSlotId }).then((r) => r.data);
// Req 78: remove the group of this slot
export const removeSlot = (studentId, courseId, slotId) =>
  api.delete(`${base(studentId, courseId)}/${slotId}`).then((r) => r.data);
