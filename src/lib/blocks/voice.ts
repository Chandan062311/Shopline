import type { AuthStore } from "../auth";
import { listProducts } from "../repo";
import { dictateSpeech, speechToText, type SttResult } from "../sarvam";

export interface TranscribeVoiceResult extends SttResult {
  raw_transcript?: string;
  cleaned_by?: "dictate" | null;
}

/**
 * Voice-input block shared by every channel (customer line, shopkeeper console,
 * WhatsApp voice notes). Saaras provides the transcript + language; Dictate then
 * cleans the message and applies the shop's catalog vocabulary. If Dictate is
 * unavailable (e.g. >30s clip), we keep the Saaras transcript.
 */
export async function transcribeVoiceNoteBlock({
  store,
  audio,
  languageCode,
}: {
  store: AuthStore;
  audio: File;
  languageCode?: string;
}): Promise<TranscribeVoiceResult> {
  const stt = await speechToText(audio, languageCode);
  const rawTranscript = (stt.transcript || "").trim();
  if (!rawTranscript) return stt;

  try {
    const products = await listProducts(store.id);
    const vocabulary: string[] = [];
    for (const product of products.slice(0, 50)) {
      vocabulary.push(product.name);
      for (const alias of product.aliases.slice(0, 2)) vocabulary.push(alias);
    }
    const mode =
      stt.language_code === "hi-IN" || stt.language_code === "en-IN"
        ? "codemix"
        : undefined;
    const dictated = await dictateSpeech(audio, {
      languageCode: stt.language_code || languageCode,
      vocabulary,
      mode,
    });
    const cleaned = (dictated.text || "").trim();
    if (cleaned && !dictated.degraded) {
      return {
        ...stt,
        transcript: cleaned,
        raw_transcript: rawTranscript,
        cleaned_by: "dictate",
      };
    }
    if (dictated.degraded) {
      console.warn("[voice-block] dictate degraded, using Saaras", dictated.degraded);
    }
  } catch (err) {
    console.warn("[voice-block] dictate failed, falling back to Saaras", err);
  }
  return { ...stt, raw_transcript: rawTranscript, cleaned_by: null };
}
