import { clientIp, getAuth } from "@/lib/auth";
import { checkRateLimit, getStoreBySlug } from "@/lib/repo";
import { transcribeVoiceNoteBlock } from "@/lib/blocks";
import { errorResponse, SarvamError } from "@/lib/sarvam";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof File)) {
      throw new SarvamError("Missing audio file.", 400, "missing_audio");
    }
    if (audio.size === 0) {
      throw new SarvamError("Audio file is empty.", 400, "empty_audio");
    }
    if (audio.size > 25 * 1024 * 1024) {
      throw new SarvamError("Audio note is too large.", 413, "audio_too_large");
    }

    // Allow either an authenticated shopkeeper or a public customer-line request
    // scoped to a real store. Rate-limit by IP to prevent abuse of the Sarvam key.
    const storeParam = form.get("store");
    const auth = await getAuth();
    let store = auth?.store ?? null;
    if (!store) {
      if (typeof storeParam !== "string" || !storeParam) {
        return Response.json({ error: "Please sign in to continue." }, { status: 401 });
      }
      store = await getStoreBySlug(storeParam);
      if (!store) return Response.json({ error: "Store not found." }, { status: 404 });
    }
    const limit = await checkRateLimit(`stt:${clientIp(request)}`, 45, 60);
    if (!limit.allowed) {
      throw new SarvamError("Too many voice notes. Please wait a moment.", 429, "rate_limited");
    }

    const language = form.get("language");
    const languageCode = typeof language === "string" ? language : undefined;
    const result = await transcribeVoiceNoteBlock({ store, audio, languageCode });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
