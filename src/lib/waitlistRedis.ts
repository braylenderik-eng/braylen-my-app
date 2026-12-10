// Server-only: the Upstash Redis connection behind the "Get updates" list.
import { Redis } from "@upstash/redis";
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

export function redisStore(r: Redis): WaitlistStore {
  return {
    async add(email, at) {
      return (await r.hsetnx(LIST, email, at)) === 1;
    },
    async hit(key) {
      const n = await r.incr(key);
      if (n === 1) await r.expire(key, 60 * 60);
      return n;
    },
  };
}
