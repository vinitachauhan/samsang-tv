// Uploaded files are served by the API ("/uploads/..."). In production the API is on another
// domain (VITE_API_URL), so prefix its origin. Absolute URLs (CDN) pass through unchanged.
const apiOrigin = (() => {
  try {
    return import.meta.env.VITE_API_URL ? new URL(import.meta.env.VITE_API_URL).origin : '';
  } catch {
    return '';
  }
})();

export const mediaUrl = (path) => (!path ? '' : /^(?:https?:\/\/|data:image\/)/.test(path) ? path : `${apiOrigin}${path}`);
