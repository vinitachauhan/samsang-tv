// Only same-app paths: "/x" but not "//evil.com" or "/\\evil.com".
export const safePath = (p, fallback = '/') => (typeof p === 'string' && /^\/(?![/\\])/.test(p) ? p : fallback);
