import { metric } from "@vercel/functions";
import { joinWaitlist } from "@/lib/waitlist";
import { redisStore, waitlistRedis } from "@/lib/waitlistRedis";

const STATUS = { joined: 200, already: 200, invalid: 400, "slow-down": 429 } as const;

export async function POST(request: Request) {
  const r = waitlistRedis();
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
