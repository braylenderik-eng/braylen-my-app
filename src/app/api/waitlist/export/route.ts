import { canExport, waitlistCsv } from "@/lib/waitlist";
import { LIST, waitlistRedis } from "@/lib/waitlistRedis";

// Download the "Get updates" list as a CSV: /api/waitlist/export?key=<WAITLIST_EXPORT_KEY>.
// Off until WAITLIST_EXPORT_KEY is set in the Vercel project's environment variables.
export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  if (!canExport(key, process.env.WAITLIST_EXPORT_KEY)) return new Response("Not found", { status: 404 });
  const r = waitlistRedis();
  if (!r) return new Response("The waitlist database isn't connected.", { status: 503 });
  const list = (await r.hgetall<Record<string, string>>(LIST)) ?? {};
  const day = new Date().toISOString().slice(0, 10);
  return new Response(waitlistCsv(list), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="portal-wars-waitlist-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
