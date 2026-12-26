import { getAuth, unauthorized } from "@/lib/auth";
import { LANGS } from "@/lib/language";
import {
  getStoreById,
  getStoreSnapshot,
  resetStoreToDemo,
  updateStoreSettings,
  type StoreSettingsPatch,
} from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";

export const maxDuration = 30;

export async function GET() {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const snapshot = await getStoreSnapshot(auth.store);
    return Response.json({
      ok: true,
      ...snapshot,
      user: auth.user,
      whatsappConfigured: Boolean(
        process.env.WHATSAPP_ACCESS_TOKEN &&
          (auth.store.whatsappPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID)
      ),
      whatsappWebhookVerifyConfigured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json()) as StoreSettingsPatch & { resetDemo?: boolean };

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

    if (body.resetDemo) {
      if (auth.store.slug !== "demo") {
        throw new SarvamError("Demo reset is only available on the demo store.", 403, "demo_only");
      }
      await resetStoreToDemo(auth.store.id);
      const refreshed = (await getStoreById(auth.store.id)) ?? updated;
      const snapshot = await getStoreSnapshot(refreshed);
      return Response.json({ ok: true, ...snapshot, user: auth.user });
    }

    const snapshot = await getStoreSnapshot(updated);
    return Response.json({ ok: true, ...snapshot, user: auth.user });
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
      const refreshed = (await getStoreById(auth.store.id)) ?? auth.store;
      const snapshot = await getStoreSnapshot(refreshed);
      return Response.json({ ok: true, ...snapshot, user: auth.user });
    }
    throw new SarvamError("Unknown action.", 400, "unknown_action");
  } catch (err) {
    return errorResponse(err);
  }
}
