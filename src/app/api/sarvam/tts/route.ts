import { getLang } from "@/lib/language";
import { errorResponse, SarvamError, textToSpeech } from "@/lib/sarvam";
import type { LangCode } from "@/lib/types";

export const maxDuration = 60;

interface TtsBody {
  text?: string;
  languageCode?: string;
  speaker?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TtsBody;
    const text = (body.text ?? "").trim();
    if (!text) throw new SarvamError("Missing text.", 400, "missing_text");

    const lang = getLang(body.languageCode) as ReturnType<typeof getLang>;
    const result = await textToSpeech({
      text,
      languageCode: lang.code as LangCode,
      speaker: body.speaker,
    });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
