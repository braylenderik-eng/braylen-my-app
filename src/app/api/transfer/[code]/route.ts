import { metric } from "@vercel/functions";
import { corsHeaders } from "@/lib/cors";
import { peekSave, takeSave } from "@/lib/transfer";
import { transferStore, waitlistRedis } from "@/lib/waitlistRedis";

const STATUS = { invalid: 400, gone: 404, "slow-down": 429 } as const;

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}

async function handle(request: Request, params: Promise<{ code: string }>, how: "peek" | "take") {
  const headers = { ...corsHeaders(request.headers.get("origin")), "Cache-Control": "no-store" };
  const r = waitlistRedis();
  if (!r) return Response.json({ ok: false, status: "unavailable" }, { status: 503, headers });
  const { code } = await params;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    const result = await (how === "peek" ? peekSave : takeSave)(transferStore(r), decodeURIComponent(code), ip);
    metric("transfer", 1, { step: how, result: result.ok ? "ok" : result.status });
    if (!result.ok) return Response.json(result, { status: STATUS[result.status], headers });
    return how === "peek" ? Response.json({ save: result.save }, { headers }) : new Response(null, { status: 204, headers });
  } catch {
    metric("transfer", 1, { step: how, result: "error" });
    return Response.json({ ok: false, status: "unavailable" }, { status: 503, headers });
  }
}

/** Look at a parked save. The code stays usable, so the player can cancel or update the app first. */
export function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(request, params, "peek");
}

/** Claim it: the app calls this once the player taps Replace. The code is deleted. */
export function DELETE(request: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(request, params, "take");
}
