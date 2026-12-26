import { errorResponse } from "@/lib/sarvam";

export const maxDuration = 60;

export async function GET(request: Request) {
  const url = new URL(request.url);
  return Response.json({
    ok: true,
    keyConfigured: Boolean(process.env.SARVAM_API_KEY),
    service: "Shopline",
    host: url.host,
    sarvam: {
      stt: "saaras:v4",
      tts: "bulbul:v4-flash",
      chat: "sarvam-105b",
      translate: "Sarvam Translate / Mayura",
      decisions: "sarvam-prism",
      documentAi: "sarvam-vision-v1",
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
