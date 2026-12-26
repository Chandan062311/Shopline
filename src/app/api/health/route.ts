import { q1 } from "@/lib/db";
import { errorResponse } from "@/lib/sarvam";

export const maxDuration = 60;

export async function GET(request: Request) {
  const url = new URL(request.url);
  let database = "ok";
  try {
    await q1("select 1");
  } catch {
    database = "unavailable";
  }
  return Response.json({
    ok: database === "ok",
    keyConfigured: Boolean(process.env.SARVAM_API_KEY),
    database,
    service: "Shopline",
    host: url.host,
    channels: ["web", "whatsapp"],
    auth: "email + session",
    sarvam: {
      stt: "saaras:v4",
      tts: "bulbul:v4-flash",
      chat: "sarvam-105b",
      translate: "Sarvam Translate / Mayura",
      decisions: "sarvam-prism",
      documentAi: "sarvam-vision-v1",
      embeddings: "embeddinggemma-2",
      vision: "gemma4",
    },
  });
}

export function POST() {
  try {
    return Response.json({ error: "Use GET /api/health" }, { status: 405 });
  } catch (err) {
    return errorResponse(err);
  }
}
