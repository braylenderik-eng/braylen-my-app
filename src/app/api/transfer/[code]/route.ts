import { metric } from "@vercel/functions";
import { corsHeaders } from "@/lib/cors";
import { takeSave } from "@/lib/transfer";
import { transferStore, waitlistRedis } from "@/lib/waitlistRedis";

const STATUS = { invalid: 400, gone: 404, "slow-down": 429 } as const;

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}

/** Claim a parked save. Works once; the code is deleted as it's read. */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const headers = { ...corsHeaders(request.headers.get("origin")), "Cache-Control": "no-store" };
  const r = waitlistRedis();
  if (!r) return Response.json({ ok: false, status: "unavailable" }, { status: 503, headers });
  const { code } = await params;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    const result = await takeSave(transferStore(r), decodeURIComponent(code), ip);
    metric("transfer", 1, { step: "take", result: result.ok ? "ok" : result.status });
    if (result.ok) return Response.json({ save: result.save }, { headers });
    return Response.json(result, { status: STATUS[result.status], headers });
  } catch {
    metric("transfer", 1, { step: "take", result: "error" });
    return Response.json({ ok: false, status: "unavailable" }, { status: 503, headers });
  }
}
