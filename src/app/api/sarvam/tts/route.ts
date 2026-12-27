import { clientIp, getAuth } from "@/lib/auth";
import { getLang } from "@/lib/language";
import { checkRateLimit, getStoreBySlug } from "@/lib/repo";
import { errorResponse, SarvamError, synthesizeClonedVoice, textToSpeech } from "@/lib/sarvam";
import type { LangCode } from "@/lib/types";

export const maxDuration = 60;

interface TtsBody {
  text?: string;
  languageCode?: string;
  speaker?: string;
  store?: string;
  useVoiceClone?: boolean;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TtsBody;
    const text = (body.text ?? "").trim();
    if (!text) throw new SarvamError("Missing text.", 400, "missing_text");
    if (text.length > 1600) throw new SarvamError("Text is too long for speech.", 400, "text_too_long");

    const auth = await getAuth();
    if (!auth) {
      if (!body.store) return Response.json({ error: "Please sign in to continue." }, { status: 401 });
      const store = await getStoreBySlug(body.store);
      if (!store) return Response.json({ error: "Store not found." }, { status: 404 });
    }
    const limit = await checkRateLimit(`tts:${clientIp(request)}`, 60, 60);
    if (!limit.allowed) {
      throw new SarvamError("Too many voice replies. Please wait a moment.", 429, "rate_limited");
    }

    const lang = getLang(body.languageCode) as ReturnType<typeof getLang>;
    let result: { audio: string } | null = null;
    let voiceUsed: "clone" | "bulbul" = "bulbul";

    if (auth && body.useVoiceClone && auth.store.voiceCloneId && auth.store.slug !== "demo") {
      try {
        result = await synthesizeClonedVoice({
          voiceId: auth.store.voiceCloneId,
          text,
          languageCode: lang.code as LangCode,
        });
        voiceUsed = "clone";
      } catch (err) {
        console.warn("[tts] cloned voice failed, falling back to Bulbul", err);
      }
    }
    if (!result) {
      result = await textToSpeech({
        text,
        languageCode: lang.code as LangCode,
        speaker: body.speaker,
      });
    }
    return Response.json({ ...result, voiceUsed });
  } catch (err) {
    return errorResponse(err);
  }
}
