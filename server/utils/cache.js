// Tiny in-memory TTL cache for public catalog reads (home rows, browse pages).
// Any content write calls clearCache() so admins see changes immediately.
// Swap for Redis when running more than one API instance.
const store = new Map();
const MAX_ENTRIES = 500;

export async function cached(key, ttlMs, compute) {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  const value = await compute();
  if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value);
  store.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}

export const clearCache = () => store.clear();
