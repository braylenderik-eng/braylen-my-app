import { metric } from "@vercel/functions";
import { parseEvent } from "@/lib/appEvents";
import { corsHeaders } from "@/lib/cors";

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}

/** One anonymous count from the app (see src/lib/appEvents.ts). Nothing is stored but the metric. */
export async function POST(request: Request) {
  const headers = corsHeaders(request.headers.get("origin"));
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    // A broken body is just an invalid event.
  }
  const event = parseEvent(body);
  if (!event) return new Response(null, { status: 400, headers });
  metric("app.event", 1, { name: event.name, rule: event.rule ?? "none" });
  return new Response(null, { status: 204, headers });
}
