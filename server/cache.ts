export interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  staleUntil: number;
  storedAt: number;
}

export interface CacheStats {
  entries: number;
  maxEntries: number;
  hits: number;
  misses: number;
  staleHits: number;
}

/**
 * Bounded in-memory LRU cache with fresh TTL and stale-while-revalidate windows.
 */
export class MemoryCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;
  private staleHits = 0;

  constructor(maxEntries = 200) {
    this.maxEntries = maxEntries;
  }

  getFresh<T>(key: string, now = Date.now()): T | null {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }
    if (now > entry.expiresAt) {
      if (now > entry.staleUntil) {
        this.store.delete(key);
        this.misses += 1;
      }
      return null;
    }
    // Refresh insertion order for LRU behavior
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.data as T;
  }

  getStale<T>(key: string, now = Date.now()): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (now > entry.staleUntil) {
      this.store.delete(key);
      return null;
    }
    this.staleHits += 1;
    return entry.data as T;
  }

  set<T>(key: string, data: T, ttlMs: number, staleTtlMs = ttlMs * 3, now = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      data,
      storedAt: now,
      expiresAt: now + ttlMs,
      staleUntil: now + Math.max(ttlMs, staleTtlMs),
    });
  }

  prune(now = Date.now()): number {
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (now > entry.staleUntil) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  getStats(): CacheStats {
    return {
      entries: this.store.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
      staleHits: this.staleHits,
    };
  }
}
