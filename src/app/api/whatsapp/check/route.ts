import { getAuth, unauthorized } from "@/lib/auth";
import { getStoreWhatsAppSecrets } from "@/lib/repo";
import { checkWhatsAppConnection, sharedWhatsAppConfig } from "@/lib/whatsapp";
import { errorResponse } from "@/lib/sarvam";

export const maxDuration = 30;

export async function POST() {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const secrets = await getStoreWhatsAppSecrets(auth.store.id);
    const shared = sharedWhatsAppConfig();
    const useShared = Boolean(shared.phoneNumberId && shared.accessToken);
    const result = await checkWhatsAppConnection({
      accessToken: useShared ? shared.accessToken : secrets.accessToken,
      phoneNumberId: useShared ? shared.phoneNumberId : auth.store.whatsappPhoneNumberId,
    });
    return Response.json({
      ok: true,
      mode: useShared ? "shared" : "own",
      result,
      checks: {
        sharedLine: Boolean(shared.phoneNumberId && shared.accessToken && shared.number),
        sharedNumber: Boolean(shared.number),
        verifyToken: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
        phoneNumberId: useShared
          ? Boolean(shared.phoneNumberId)
          : Boolean(auth.store.whatsappPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID),
        accessToken: useShared
          ? Boolean(shared.accessToken)
          : Boolean(secrets.accessToken || process.env.WHATSAPP_ACCESS_TOKEN),
        appSecret: useShared
          ? Boolean(shared.appSecret)
          : Boolean(secrets.appSecret || process.env.WHATSAPP_APP_SECRET),
        ownerNotify: Boolean(auth.store.whatsappNotifyNumber),
        ownerAlertTemplate: process.env.WHATSAPP_ORDER_ALERT_TEMPLATE || null,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
