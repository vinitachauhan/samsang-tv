// In-app path like "/title/sintel?x=1". Rejects protocol-relative "//evil.com",
// backslashes ("/\\evil.com" is treated as "//evil.com" by browsers) and control characters.
export const isSafeAppPath = (v) => typeof v === 'string' && /^\/(?![/\\])[\w\-/?=&.%#]*$/.test(v);
export const isHttpsUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
};
