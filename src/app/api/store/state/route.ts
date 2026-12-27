import { getAuth, unauthorized } from "@/lib/auth";
import type { AuthUser } from "@/lib/auth";
import { LANGS } from "@/lib/language";
import {
  ensureVoiceAgentToken,
  getStoreById,
  getStoreSnapshot,
  resetStoreToDemo,
  rotateVoiceAgentToken,
  updateStoreSettings,
  updateStoreWhatsAppSecrets,
  type StoreSettingsPatch,
  type StoreSnapshot,
} from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";
import { sharedWhatsAppConfig } from "@/lib/whatsapp";

export const maxDuration = 30;

function storeStatePayload(snapshot: StoreSnapshot, user: AuthUser) {
  const store = snapshot.store;
  const envToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const hasToken = store.whatsappAccessTokenSet || Boolean(envToken);
  const hasPhoneId = Boolean(store.whatsappPhoneNumberId || envPhoneId);
  return {
    ok: true,
    ...snapshot,
    user,
    whatsappConfigured: Boolean(hasToken && hasPhoneId),
    whatsappAccessTokenSet: store.whatsappAccessTokenSet,
    whatsappAppSecretSet: store.whatsappAppSecretSet,
    whatsappEnvFallback: Boolean(envToken && envPhoneId),
    whatsappWebhookVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN || "",
    whatsappWebhookVerifyConfigured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
    voiceCloneReady: Boolean(store.voiceCloneId),
    voiceCloneLang: store.voiceCloneLang,
    sharedWhatsApp: (() => {
      const shared = sharedWhatsAppConfig();
      return {
        configured: Boolean(shared.phoneNumberId && shared.number && shared.accessToken),
        number: shared.number,
        numberConfigured: Boolean(shared.number),
        accessTokenConfigured: Boolean(shared.accessToken),
        appSecretConfigured: Boolean(shared.appSecret),
        shopCode: store.slug,
      };
    })(),
  };
}

async function refreshedSnapshot(storeId: string): Promise<StoreSnapshot> {
  const store = await getStoreById(storeId);
  if (!store) throw new SarvamError("Store not found.", 404, "store_not_found");
  return getStoreSnapshot(store);
}

export async function GET() {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const snapshot = await getStoreSnapshot(auth.store);
    return Response.json(storeStatePayload(snapshot, auth.user));
  } catch (err) {
    return errorResponse(err);
  }
}

interface StorePatchBody extends StoreSettingsPatch {
  resetDemo?: boolean;
  whatsappAccessToken?: string | null;
  whatsappAppSecret?: string | null;
  rotateVoiceAgentToken?: boolean;
}

export async function PATCH(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json()) as StorePatchBody;

    const patch: StoreSettingsPatch = {};
    if (typeof body.name === "string") {
      const name = body.name.trim().slice(0, 80);
      if (!name) throw new SarvamError("Store name cannot be empty.", 400, "invalid_name");
      patch.name = name;
    }
    if (typeof body.ownerLang === "string") {
      if (!LANGS.some((l) => l.code === body.ownerLang)) {
        throw new SarvamError("Unsupported language.", 400, "invalid_language");
      }
      patch.ownerLang = body.ownerLang;
    }
    const cleanPhone = (value: unknown): string | null | undefined => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      const s = String(value).trim().replace(/[^\d+]/g, "");
      return s ? s : null;
    };
    const cleanDigits = (value: unknown): string | null | undefined => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      const s = String(value).trim().replace(/[^\d]/g, "");
      return s ? s : null;
    };
    const waNumber = cleanPhone(body.whatsappNumber);
    if (waNumber !== undefined) patch.whatsappNumber = waNumber;
    const waNotify = cleanPhone(body.whatsappNotifyNumber);
    if (waNotify !== undefined) patch.whatsappNotifyNumber = waNotify;
    const waPhoneId = cleanDigits(body.whatsappPhoneNumberId);
    if (waPhoneId !== undefined) patch.whatsappPhoneNumberId = waPhoneId;

    const updated = await updateStoreSettings(auth.store.id, patch);
    if (!updated) throw new SarvamError("Could not update store.", 500, "update_failed");

    const secretPatch: { accessToken?: string | null; appSecret?: string | null } = {};
    if (body.whatsappAccessToken !== undefined) {
      const t = typeof body.whatsappAccessToken === "string" ? body.whatsappAccessToken.trim() : "";
      secretPatch.accessToken = t || null;
    }
    if (body.whatsappAppSecret !== undefined) {
      const s = typeof body.whatsappAppSecret === "string" ? body.whatsappAppSecret.trim() : "";
      secretPatch.appSecret = s || null;
    }
    if (secretPatch.accessToken !== undefined || secretPatch.appSecret !== undefined) {
      try {
        await updateStoreWhatsAppSecrets(auth.store.id, secretPatch);
      } catch (err) {
        throw new SarvamError(
          err instanceof Error ? err.message : "Could not save WhatsApp credentials.",
          500,
          "secret_save_failed"
        );
      }
    }
    if (body.rotateVoiceAgentToken) {
      await rotateVoiceAgentToken(auth.store.id);
    } else {
      await ensureVoiceAgentToken(auth.store.id);
    }

    if (body.resetDemo) {
      if (auth.store.slug !== "demo") {
        throw new SarvamError("Demo reset is only available on the demo store.", 403, "demo_only");
      }
      await resetStoreToDemo(auth.store.id);
    }

    const snapshot = await refreshedSnapshot(auth.store.id);
    return Response.json(storeStatePayload(snapshot, auth.user));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json().catch(() => ({}))) as { action?: string };
    if (body.action === "reset" || !body.action) {
      if (auth.store.slug !== "demo") {
        throw new SarvamError("Demo reset is only available on the demo store.", 403, "demo_only");
      }
      await resetStoreToDemo(auth.store.id);
      const snapshot = await refreshedSnapshot(auth.store.id);
      return Response.json(storeStatePayload(snapshot, auth.user));
    }
    throw new SarvamError("Unknown action.", 400, "unknown_action");
  } catch (err) {
    return errorResponse(err);
  }
}
