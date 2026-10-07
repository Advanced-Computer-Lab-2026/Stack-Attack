// safeLink.js — only follow links that stay inside this app
// Owner: Whole team (shared)
//
// Notifications carry a `link` that came from the server/database. Before we
// navigate to it we make sure it is a plain in-app path like "/my-schedule":
// no "javascript:" or other schemes, no "//other-site.com", no backslashes or
// hidden control characters. Anything else is ignored.

export function safeInternalPath(link) {
  if (typeof link !== 'string') return null;
  const path = link.trim();
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(path)) return null;
  if (path.length > 300) return null;
  return path;
}
