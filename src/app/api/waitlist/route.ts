import { Redis } from "@upstash/redis";
import { metric } from "@vercel/functions";
import { joinWaitlist, type WaitlistStore } from "@/lib/waitlist";

// Emails live in one Redis hash: email → when it joined. View it in Vercel → Storage → Upstash → Data Browser (key "waitlist").
const LIST = "waitlist";

let redis: Redis | null = null;
function client() {
  // The Vercel Upstash integration names these KV_REST_API_*; Upstash's own setup names them UPSTASH_REDIS_REST_*.
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  redis ??= new Redis({ url, token });
  return redis;
}

function redisStore(r: Redis): WaitlistStore {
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

const STATUS = { joined: 200, already: 200, invalid: 400, "slow-down": 429 } as const;

export async function POST(request: Request) {
  const r = client();
  if (!r) return Response.json({ ok: false, status: "unavailable" }, { status: 503 });
  let body: { email?: unknown; website?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    // An empty or broken body is just an invalid email.
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    const result = await joinWaitlist(redisStore(r), body, ip);
    metric("waitlist.signup", 1, { result: result.status });
    return Response.json(result, { status: STATUS[result.status] });
  } catch {
    metric("waitlist.signup", 1, { result: "error" });
    return Response.json({ ok: false, status: "unavailable" }, { status: 503 });
  }
}
