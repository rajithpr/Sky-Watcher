// Simple in-memory cache for OpenSky responses
interface CacheEntry {
  flights: unknown[];
  count: number;
  timestamp: number;
  fetchedAt: number;
  error?: string | null;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60000;

export function getCached(key: string): CacheEntry | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry;
}

export function setCache(
  key: string,
  flights: unknown[],
  count: number,
  timestamp: number,
  error?: string | null
): void {
  cache.set(key, {
    flights,
    count,
    timestamp,
    fetchedAt: Date.now(),
    error: error ?? null,
  });
}

export function cacheKey(lat: number, lon: number, radius: number): string {
  return `${lat.toFixed(2)},${lon.toFixed(2)},${radius.toFixed(0)}`;
}
