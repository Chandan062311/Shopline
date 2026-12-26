import { clientIp, getAuth, unauthorized } from "@/lib/auth";
import { checkRateLimit } from "@/lib/repo";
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
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const limit = await checkRateLimit(`translate:${clientIp(request)}`, 30, 60);
    if (!limit.allowed) throw new SarvamError("Too many translations. Please wait.", 429, "rate_limited");

    const body = (await request.json()) as TranslateBody;
    const text = (body.text ?? "").trim();
    const targetLanguageCode = (body.targetLanguageCode ?? "").trim();
    if (!text) throw new SarvamError("Missing text.", 400, "missing_text");
    if (!targetLanguageCode) {
      throw new SarvamError("Missing targetLanguageCode.", 400, "missing_target_language");
    }

    const result = await translateText({
      text: text.slice(0, 2000),
      sourceLanguageCode: body.sourceLanguageCode || "auto",
      targetLanguageCode,
      speakerGender: body.speakerGender,
    });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
