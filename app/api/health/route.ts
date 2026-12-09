import { foundationHealth } from "@/lib/foundation-health";

export const dynamic = "force-dynamic";

export async function GET() {
  const health = await foundationHealth();
  return Response.json({ database: health.database, ready: health.ready }, {
    status: health.ready ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
