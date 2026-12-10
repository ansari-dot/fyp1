'use strict';

/**
 * Lightweight in-memory TTL cache with in-flight request deduplication.
 * Used for high-read catalog/metadata endpoints without requiring external Redis.
 */
class MemoryCache {
  constructor() {
    this.store = new Map();
    this.inflight = new Map();
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key, value, ttlMs = 60_000) {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
    return value;
  }

  del(key) {
    this.store.delete(key);
  }

  delPrefix(prefix) {
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) {
        this.store.delete(k);
      }
    }
  }

  clear() {
    this.store.clear();
    this.inflight.clear();
  }

  async getOrSet(key, ttlMs, loader) {
    const cached = this.get(key);
    if (cached !== undefined) return cached;

    if (this.inflight.has(key)) {
      return this.inflight.get(key);
    }

    const promise = Promise.resolve()
      .then(loader)
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    return promise;
  }
}

module.exports = new MemoryCache();
