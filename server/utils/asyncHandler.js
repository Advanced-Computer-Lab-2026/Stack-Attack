// asyncHandler.js — lets async controllers throw errors safely
// Owner: Whole team (shared)
//
// Usage in a route file:
//   router.get('/', protect, asyncHandler(listCourses));

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export default asyncHandler;
