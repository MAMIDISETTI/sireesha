import Redis from "ioredis";

// Falls back to an in-memory store if REDIS_URL is missing, so the app boots
// locally without Redis for read-only flows. State machine still works in
// single-process dev mode.

class MemoryRedis {
  private store = new Map<string, { value: string; expiresAt?: number }>();

  async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt < Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, mode?: string, duration?: number) {
    const expiresAt = mode === "EX" && duration ? Date.now() + duration * 1000 : undefined;
    this.store.set(key, { value, expiresAt });
    return "OK";
  }

  async del(key: string) {
    return this.store.delete(key) ? 1 : 0;
  }

  async expire(key: string, seconds: number) {
    const entry = this.store.get(key);
    if (!entry) return 0;
    entry.expiresAt = Date.now() + seconds * 1000;
    return 1;
  }

  on() { /* noop */ }
  duplicate() { return this; }
  quit() { return Promise.resolve("OK"); }
}

declare global {
  // eslint-disable-next-line no-var
  var redisGlobal: Redis | MemoryRedis | undefined;
}

function createRedis(): Redis | MemoryRedis {
  const url = process.env.REDIS_URL;
  if (!url) {
    console.warn("[redis] REDIS_URL not set — using in-memory store. NOT recommended for production.");
    return new MemoryRedis();
  }
  const client = new Redis(url, { maxRetriesPerRequest: null, enableReadyCheck: false });
  client.on("error", (err) => console.error("[redis] error", err.message));
  return client;
}

// Lazy proxy — avoid touching env at module load (so `next build` page-data
// collection doesn't fail when REDIS_URL isn't configured at build time).
function getRedis(): Redis | MemoryRedis {
  if (!global.redisGlobal) global.redisGlobal = createRedis();
  return global.redisGlobal;
}

export const redis: Redis | MemoryRedis = new Proxy({} as any, {
  get(_t, prop) {
    const target: any = getRedis();
    const v = target[prop];
    return typeof v === "function" ? v.bind(target) : v;
  },
});
