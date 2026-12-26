import { getAuth, unauthorized } from "@/lib/auth";
import { getStoreWhatsAppSecrets } from "@/lib/repo";
import { checkWhatsAppConnection } from "@/lib/whatsapp";
import { errorResponse } from "@/lib/sarvam";

export const maxDuration = 30;

export async function POST() {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const secrets = await getStoreWhatsAppSecrets(auth.store.id);
    const result = await checkWhatsAppConnection({
      accessToken: secrets.accessToken,
      phoneNumberId: auth.store.whatsappPhoneNumberId,
    });
    return Response.json({
      ok: true,
      result,
      checks: {
        verifyToken: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
        phoneNumberId: Boolean(auth.store.whatsappPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID),
        accessToken: Boolean(secrets.accessToken || process.env.WHATSAPP_ACCESS_TOKEN),
        appSecret: Boolean(secrets.appSecret || process.env.WHATSAPP_APP_SECRET),
        ownerNotify: Boolean(auth.store.whatsappNotifyNumber),
        ownerAlertTemplate: process.env.WHATSAPP_ORDER_ALERT_TEMPLATE || null,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
