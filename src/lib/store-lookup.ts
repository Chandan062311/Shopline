import type { AuthStore } from "./auth";
import { getStoreByWhatsAppPhoneNumberId } from "./repo";

export async function getAuthStoreByPhoneNumberIdSafe(
  phoneNumberId: string
): Promise<AuthStore | null> {
  try {
    return await getStoreByWhatsAppPhoneNumberId(phoneNumberId);
  } catch (err) {
    console.error("[whatsapp] store lookup failed", err);
    return null;
  }
}
