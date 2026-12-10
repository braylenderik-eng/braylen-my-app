import { metric } from "@vercel/functions";
import { corsHeaders } from "@/lib/cors";
import { putSave } from "@/lib/transfer";
import { transferStore, waitlistRedis } from "@/lib/waitlistRedis";

const STATUS = { invalid: 400, "too-big": 413, "slow-down": 429 } as const;

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}

/** Park a save under a one-time code for the app to pick up. */
export async function POST(request: Request) {
  const headers = corsHeaders(request.headers.get("origin"));
  const r = waitlistRedis();
  if (!r) return Response.json({ ok: false, status: "unavailable" }, { status: 503, headers });
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    // A broken body is just an invalid save.
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    const result = await putSave(transferStore(r), body, ip);
    metric("transfer", 1, { step: "put", result: result.ok ? "ok" : result.status });
    if (result.ok) return Response.json({ code: result.code }, { headers });
    return Response.json(result, { status: STATUS[result.status], headers });
  } catch {
    metric("transfer", 1, { step: "put", result: "error" });
    return Response.json({ ok: false, status: "unavailable" }, { status: 503, headers });
  }
}
