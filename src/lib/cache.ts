import type { Series } from "./types";

/** A cached history entry. Kept in memory and in localStorage, so the widget can show data offline. */
export interface CacheEntry {
  fetchedAt: number;
  series: Series;
  converted: boolean;
  limited: boolean;
}

const BASE_PREFIX = "crypto-widget:history:";
/** Bump the version when the meaning of cached series changes; older entries are dropped. */
const PREFIX = `${BASE_PREFIX}v2:`;
const memory = new Map<string, CacheEntry>();

function dropOutdatedEntries(): void {
  try {
    const outdated: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(BASE_PREFIX) && !key.startsWith(PREFIX)) outdated.push(key);
    }
    outdated.forEach((key) => localStorage.removeItem(key));
  } catch {
    /* no storage (tests) */
  }
}

dropOutdatedEntries();

export function cacheKey(...parts: string[]): string {
  return parts.join("|");
}

export function readCache(key: string): CacheEntry | undefined {
  const hit = memory.get(key);
  if (hit) return hit;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return undefined;
    const entry = JSON.parse(raw) as CacheEntry;
    memory.set(key, entry);
    return entry;
  } catch {
    return undefined;
  }
}

export function writeCache(key: string, entry: CacheEntry): void {
  memory.set(key, entry);
  const raw = JSON.stringify(entry);
  try {
    localStorage.setItem(PREFIX + key, raw);
  } catch {
    // Storage full: drop the oldest persisted entries and try once more.
    evictOldest(10);
    try {
      localStorage.setItem(PREFIX + key, raw);
    } catch {
      /* the memory copy is enough */
    }
  }
}

function evictOldest(count: number): void {
  const entries: Array<{ key: string; fetchedAt: number }> = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(PREFIX)) continue;
    try {
      entries.push({ key, fetchedAt: (JSON.parse(localStorage.getItem(key)!) as CacheEntry).fetchedAt });
    } catch {
      entries.push({ key, fetchedAt: 0 });
    }
  }
  entries
    .sort((a, b) => a.fetchedAt - b.fetchedAt)
    .slice(0, count)
    .forEach((entry) => localStorage.removeItem(entry.key));
}
