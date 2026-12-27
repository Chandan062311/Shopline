import { q1 } from "@/lib/db";

export const maxDuration = 60;

export async function GET() {
  let database = "ok";
  try {
    await q1("select 1");
  } catch {
    database = "unavailable";
  }
  return Response.json({ ok: database === "ok", database, service: "Shopline" });
}

export function POST() {
  return Response.json({ error: "Use GET /api/health" }, { status: 405 });
}
