import { errorResponse, SarvamError, translateText } from "@/lib/sarvam";

export const maxDuration = 60;

interface TranslateBody {
  text?: string;
  sourceLanguageCode?: string;
  targetLanguageCode?: string;
  speakerGender?: "Male" | "Female";
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TranslateBody;
    const text = (body.text ?? "").trim();
    const targetLanguageCode = (body.targetLanguageCode ?? "").trim();
    if (!text) throw new SarvamError("Missing text.", 400, "missing_text");
    if (!targetLanguageCode) {
      throw new SarvamError("Missing targetLanguageCode.", 400, "missing_target_language");
    }

    const result = await translateText({
      text,
      sourceLanguageCode: body.sourceLanguageCode || "auto",
      targetLanguageCode,
      speakerGender: body.speakerGender,
    });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
