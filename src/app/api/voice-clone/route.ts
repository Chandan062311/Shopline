import { getAuth, unauthorized } from "@/lib/auth";
import { checkRateLimit, updateStoreVoiceClone } from "@/lib/repo";
import {
  createClonedVoice,
  deleteClonedVoice,
  errorResponse,
  SarvamError,
} from "@/lib/sarvam";

export const maxDuration = 90;

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    if (auth.store.slug === "demo") {
      throw new SarvamError(
        "Create your own shop to save your own voice for reminders.",
        403,
        "demo_voice_disabled"
      );
    }

    const limit = await checkRateLimit(`voice_clone_create:${auth.store.id}`, 6, 3600);
    if (!limit.allowed) {
      throw new SarvamError("Too many voice uploads. Please try again later.", 429, "rate_limited");
    }

    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof File)) {
      throw new SarvamError("Missing voice recording.", 400, "missing_audio");
    }
    if (audio.size === 0) throw new SarvamError("The recording is empty.", 400, "empty_audio");
    if (audio.size > 25 * 1024 * 1024) {
      throw new SarvamError("Recording is too large.", 413, "audio_too_large");
    }
    if (!(audio.type || "").toLowerCase().startsWith("audio/")) {
      throw new SarvamError("Please upload an audio recording.", 415, "unsupported_audio");
    }
    if (String(form.get("consent") || "") !== "true") {
      throw new SarvamError(
        "Please confirm this is your own voice before saving it.",
        400,
        "consent_required"
      );
    }

    const created = await createClonedVoice({
      file: audio,
      name: `Shopline ${auth.store.name}`,
      languageCode: auth.store.ownerLang,
    });

    const previousId = auth.store.voiceCloneId;
    await updateStoreVoiceClone(auth.store.id, created.voiceId, auth.store.ownerLang);
    if (previousId && previousId !== created.voiceId) {
      deleteClonedVoice(previousId).catch((err) => {
        console.warn("[voice-clone] could not delete previous voice", err);
      });
    }

    return Response.json({
      ok: true,
      voiceCloneReady: true,
      voiceCloneLang: auth.store.ownerLang,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE() {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    if (auth.store.slug === "demo") {
      throw new SarvamError("Demo doesn't store a personal voice.", 403, "demo_voice_disabled");
    }
    const voiceId = auth.store.voiceCloneId;
    if (!voiceId) return Response.json({ ok: true, voiceCloneReady: false });
    let deleted = false;
    try {
      await deleteClonedVoice(voiceId);
      deleted = true;
    } catch (err) {
      console.warn("[voice-clone] remote voice delete failed; clearing locally", err);
    }
    await updateStoreVoiceClone(auth.store.id, null, null);
    return Response.json({ ok: true, voiceCloneReady: false, deleted });
  } catch (err) {
    return errorResponse(err);
  }
}
