interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();
const DEFAULT_TTL_MS = 20_000;

/**
 * Computes and caches a value in-memory for a short TTL window to avoid
 * repeated expensive database aggregations on frequent dashboard refreshes.
 */
export async function getCachedOrCompute<T>(
  key: string,
  compute: () => Promise<T>,
  ttlMs: number = DEFAULT_TTL_MS
): Promise<T> {
  if (process.env.VITEST || process.env.NODE_ENV === "test") {
    return compute();
  }
  const existing = store.get(key);
  const now = Date.now();
  if (existing && existing.expiresAt > now) {
    return existing.value as T;
  }
  const value = await compute();
  store.set(key, { value, expiresAt: now + ttlMs });
  return value;
}

/**
 * Invalidates all cached dashboard stats entries for an organization after any write.
 */
export function invalidateOrgDashboardCache(organizationId: string): void {
  const prefix = `dashboard:${organizationId}:`;
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

/**
 * Clears all in-memory cache entries (useful for tests or manual resets).
 */
export function clearCache(): void {
  store.clear();
}
