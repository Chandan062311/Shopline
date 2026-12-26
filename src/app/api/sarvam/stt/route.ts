import { errorResponse, SarvamError, speechToText } from "@/lib/sarvam";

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
    const language = form.get("language");
    const languageCode = typeof language === "string" ? language : undefined;

    const result = await speechToText(audio, languageCode);
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
