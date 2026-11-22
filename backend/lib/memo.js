// Things read from the database again and again for every message (the settings, the contacts, the horses of the
// meeting) are kept for a few seconds. The database is far away, and every round trip costs 150 ms or more.

/** A small cache: get(key, ttlMs, load) gives the kept value while it is fresh, else loads it. forget() drops keys. */
function createMemo({ now = () => Date.now(), enabled = true } = {}) {
  const kept = new Map();
  return {
    async get(key, ttlMs, load) {
      if (!enabled) return load();
      const hit = kept.get(key);
      if (hit && hit.until > now()) return hit.value;
      const value = await load();
      kept.set(key, { value, until: now() + ttlMs });
      return value;
    },
    forget(...keys) {
      for (const key of keys) kept.delete(key);
    },
    clear() {
      kept.clear();
    },
  };
}

module.exports = { createMemo };
