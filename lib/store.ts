import { Redis } from "@upstash/redis";
import { createClient } from "redis";

/**
 * Small key/value abstraction.
 * - On the VPS : local Redis (REDIS_URL, e.g. redis://127.0.0.1:6379).
 * - On Vercel : Upstash Redis (env vars added automatically by the
 *   Vercel "Upstash for Redis" integration).
 * - In local dev without env vars : in-memory store (single process only).
 */
interface KV {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  sadd(key: string, member: string): Promise<void>;
  srem(key: string, member: string): Promise<void>;
  smembers(key: string): Promise<string[]>;
  /** SET key value NX PX ms — returns true if the key was set. */
  setnx(key: string, value: string, ttlMs: number): Promise<boolean>;
  /** Increment a counter; the TTL is set when the counter is created. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  /** Every stored entry, with its remaining lifetime (export to another server). */
  dump(): Promise<Entry[]>;
  /** Erase everything (before an import). */
  flush(): Promise<void>;
}

/** One stored key, as written in an export file. `ttl` : seconds left, null = permanent. */
export type Entry = { key: string; ttl: number | null } & ({ type: "string"; value: unknown } | { type: "set"; members: string[] });

/** Set members come back JSON-decoded from some clients : always give them back as the stored text. */
const memberText = (m: unknown) => (typeof m === "string" ? m : JSON.stringify(m));

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const redisUrl = process.env.REDIS_URL;

export const usingMemoryStore = !redisUrl && !(url && token);

/** Same encoding as @upstash/redis, so data copied from Upstash reads back identically. */
const encode = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));
function decode<T>(raw: string | null): T | null {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return raw as T;
  }
}

type NodeRedis = ReturnType<typeof createClient>;
const gr = globalThis as unknown as { __redis?: Promise<NodeRedis> };

function localRedisKV(): KV {
  const client = () =>
    (gr.__redis ??= (async () => {
      const c = createClient({ url: redisUrl });
      c.on("error", (e) => console.error("Redis :", e));
      await c.connect();
      return c;
    })());
  return {
    async get<T>(key: string) {
      return decode<T>(await (await client()).get(key));
    },
    async set(key, value, ttlSeconds) {
      const c = await client();
      if (ttlSeconds) await c.set(key, encode(value), { EX: ttlSeconds });
      else await c.set(key, encode(value));
    },
    async del(key) {
      await (await client()).del(key);
    },
    async sadd(key, member) {
      await (await client()).sAdd(key, encode(member));
    },
    async srem(key, member) {
      await (await client()).sRem(key, encode(member));
    },
    async smembers(key) {
      return (await (await client()).sMembers(key)).map((m) => decode<string>(m) as string);
    },
    async setnx(key, value, ttlMs) {
      const res = await (await client()).set(key, encode(value), { NX: true, PX: ttlMs });
      return res === "OK";
    },
    async incr(key, ttlSeconds) {
      const c = await client();
      const n = await c.incr(key);
      if (n === 1) await c.expire(key, ttlSeconds);
      return n;
    },
    async dump() {
      const c = await client();
      const out: Entry[] = [];
      for await (const batch of c.scanIterator({ COUNT: 1000 })) {
        for (const key of Array.isArray(batch) ? batch : [batch]) {
          const type = await c.type(key);
          const t = await c.ttl(key);
          if (t === -2) continue; // deleted in between
          const ttl = t > 0 ? t : null;
          if (type === "set") out.push({ key, type: "set", members: await c.sMembers(key), ttl });
          else if (type === "string") {
            const raw = await c.get(key);
            if (raw !== null) out.push({ key, type: "string", value: decode(raw), ttl });
          }
        }
      }
      return out;
    },
    async flush() {
      await (await client()).flushDb();
    },
  };
}

function redisKV(): KV {
  const r = new Redis({ url: url!, token: token! });
  return {
    async get<T>(key: string) {
      return (await r.get<T>(key)) ?? null;
    },
    async set(key, value, ttlSeconds) {
      if (ttlSeconds) await r.set(key, value, { ex: ttlSeconds });
      else await r.set(key, value);
    },
    async del(key) {
      await r.del(key);
    },
    async sadd(key, member) {
      await r.sadd(key, member);
    },
    async srem(key, member) {
      await r.srem(key, member);
    },
    async smembers(key) {
      return (await r.smembers(key)) as string[];
    },
    async setnx(key, value, ttlMs) {
      const res = await r.set(key, value, { nx: true, px: ttlMs });
      return res === "OK";
    },
    async incr(key, ttlSeconds) {
      const n = await r.incr(key);
      if (n === 1) await r.expire(key, ttlSeconds);
      return n;
    },
    async dump() {
      const found: { key: string; type: string }[] = [];
      let cursor = "0";
      do {
        const [next, keys] = await r.scan(cursor, { count: 1000, withType: true });
        found.push(...keys);
        cursor = String(next);
      } while (cursor !== "0");
      const wanted = found.filter((k) => k.type === "string" || k.type === "set");
      const out: Entry[] = [];
      for (let i = 0; i < wanted.length; i += 200) {
        const chunk = wanted.slice(i, i + 200);
        const p = r.pipeline();
        for (const k of chunk) {
          if (k.type === "set") p.smembers(k.key);
          else p.get(k.key);
          p.ttl(k.key);
        }
        const res = await p.exec();
        chunk.forEach((k, j) => {
          const v = res[2 * j];
          const t = res[2 * j + 1] as number;
          if (v === null || t === -2) return; // deleted in between
          const ttl = t > 0 ? t : null;
          out.push(
            k.type === "set"
              ? { key: k.key, type: "set", members: (v as unknown[]).map(memberText), ttl }
              : { key: k.key, type: "string", value: v, ttl },
          );
        });
      }
      return out;
    },
    async flush() {
      await r.flushdb();
    },
  };
}

type MemEntry = { value: unknown; expiresAt: number | null; set?: true };
const g = globalThis as unknown as { __memkv?: Map<string, MemEntry> };

function memoryKV(): KV {
  const m = (g.__memkv ??= new Map<string, MemEntry>());
  const read = (key: string) => {
    const e = m.get(key);
    if (!e) return undefined;
    if (e.expiresAt && e.expiresAt < Date.now()) {
      m.delete(key);
      return undefined;
    }
    return e;
  };
  return {
    async get<T>(key: string) {
      const e = read(key);
      return e ? (structuredClone(e.value) as T) : null;
    },
    async set(key, value, ttlSeconds) {
      m.set(key, {
        value: structuredClone(value),
        expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
      });
    },
    async del(key) {
      m.delete(key);
    },
    async sadd(key, member) {
      const e = read(key);
      const s = new Set<string>((e?.value as string[]) ?? []);
      s.add(member);
      m.set(key, { value: [...s], expiresAt: null, set: true });
    },
    async srem(key, member) {
      const e = read(key);
      const s = new Set<string>((e?.value as string[]) ?? []);
      s.delete(member);
      m.set(key, { value: [...s], expiresAt: null, set: true });
    },
    async smembers(key) {
      return [...((read(key)?.value as string[]) ?? [])];
    },
    async setnx(key, value, ttlMs) {
      if (read(key)) return false;
      m.set(key, { value, expiresAt: Date.now() + ttlMs });
      return true;
    },
    async incr(key, ttlSeconds) {
      const e = read(key);
      const n = ((e?.value as number) ?? 0) + 1;
      m.set(key, { value: n, expiresAt: e?.expiresAt ?? Date.now() + ttlSeconds * 1000 });
      return n;
    },
    async dump() {
      const out: Entry[] = [];
      for (const key of [...m.keys()]) {
        const e = read(key);
        if (!e) continue;
        const ttl = e.expiresAt ? Math.max(1, Math.ceil((e.expiresAt - Date.now()) / 1000)) : null;
        out.push(e.set ? { key, type: "set", members: [...(e.value as string[])], ttl } : { key, type: "string", value: structuredClone(e.value), ttl });
      }
      return out;
    },
    async flush() {
      m.clear();
    },
  };
}

export const kv: KV = redisUrl ? localRedisKV() : usingMemoryStore ? memoryKV() : redisKV();

/**
 * Run `fn` while holding a short lock on `name`, so that concurrent requests
 * (e.g. 20 students joining at the same time) don't overwrite each other.
 */
export async function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const key = `lock:${name}`;
  const id = Math.random().toString(36).slice(2);
  const deadline = Date.now() + 8000;
  while (!(await kv.setnx(key, id, 5000))) {
    if (Date.now() > deadline) throw new Error("Serveur occupé, réessaie.");
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 60));
  }
  try {
    return await fn();
  } finally {
    if ((await kv.get<string>(key)) === id) await kv.del(key);
  }
}
