// Server-only: the Upstash Redis connection behind the "Get updates" list.
import { Redis } from "@upstash/redis";
import type { TransferStore } from "./transfer";
import type { WaitlistStore } from "./waitlist";

// Emails live in one Redis hash: email → when it joined. View it in Vercel → Storage → Upstash → Data Browser (key "waitlist").
export const LIST = "waitlist";

let redis: Redis | null = null;
/** The Redis client, or null when the database isn't connected (e.g. local development). */
export function waitlistRedis() {
  // The Vercel Upstash integration names these KV_REST_API_*; Upstash's own setup names them UPSTASH_REDIS_REST_*.
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  redis ??= new Redis({ url, token });
  return redis;
}

/** Count a try against a key for an hour (rate limits). */
async function hit(r: Redis, key: string) {
  const n = await r.incr(key);
  if (n === 1) await r.expire(key, 60 * 60);
  return n;
}

export function redisStore(r: Redis): WaitlistStore {
  return {
    async add(email, at) {
      return (await r.hsetnx(LIST, email, at)) === 1;
    },
    hit: (key) => hit(r, key),
  };
}

/** "Move to app" saves: key transfer:<code>, gone after one read or a day. */
export function transferStore(r: Redis): TransferStore {
  return {
    async put(code, save, ttl) {
      // Stored as-is: automatic JSON parsing would hand back an object instead of the save text.
      return (await r.set(`transfer:${code}`, save, { nx: true, ex: ttl })) !== null;
    },
    async take(code) {
      const v = await r.getdel<unknown>(`transfer:${code}`);
      if (v === null || v === undefined) return null;
      return typeof v === "string" ? v : JSON.stringify(v);
    },
    hit: (key) => hit(r, key),
  };
}
