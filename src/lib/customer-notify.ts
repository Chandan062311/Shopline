import type { AuthStore } from "./auth";
import {
  appendConversationMessage,
  getOrCreateConversation,
  getStoreWhatsAppSecrets,
  normalizeCustomerPhone,
  upsertCustomerContact,
} from "./repo";
import { SarvamError, translateText } from "./sarvam";
import type { Customer, Order, OrderStatus } from "./types";
import { sendWhatsAppText, sharedWhatsAppConfig } from "./whatsapp";

interface OutboundConfig {
  phoneNumberId: string;
  accessToken: string;
}

async function resolveStoreOutbound(store: AuthStore): Promise<OutboundConfig | null> {
  const shared = sharedWhatsAppConfig();
  if (shared.phoneNumberId && shared.accessToken) {
    return { phoneNumberId: shared.phoneNumberId, accessToken: shared.accessToken };
  }
  const secrets = await getStoreWhatsAppSecrets(store.id);
  const phoneNumberId = store.whatsappPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  const accessToken = secrets.accessToken || process.env.WHATSAPP_ACCESS_TOKEN || "";
  if (!phoneNumberId || !accessToken) return null;
  return { phoneNumberId, accessToken };
}

const STATUS_LABEL: Record<OrderStatus, string> = {
  confirmed: "confirmed",
  packing: "being packed",
  out_for_delivery: "out for delivery",
  delivered: "delivered",
  cancelled: "cancelled",
};

export async function notifyCustomerOrderStatus(
  store: AuthStore,
  order: Order,
  status: OrderStatus
): Promise<{ notified: boolean; error?: string }> {
  const phone = normalizeCustomerPhone(order.customerPhone);
  if (!phone) return { notified: false, error: "missing_phone" };
  const outbound = await resolveStoreOutbound(store).catch(() => null);
  if (!outbound) return { notified: false, error: "whatsapp_not_connected" };

  const english = `${store.name}: Order ${order.code} is ${STATUS_LABEL[status]}.`;
  let message = english;
  if (order.customerLang && order.customerLang !== "en-IN") {
    try {
      const translated = await translateText({
        text: english,
        sourceLanguageCode: "en-IN",
        targetLanguageCode: order.customerLang,
      });
      if (translated.translated_text?.trim()) message = translated.translated_text.trim();
    } catch (err) {
      console.warn("[customer-notify] status translation failed", err);
    }
  }

  const sent = await sendWhatsAppText({
    to: phone,
    body: message,
    phoneNumberId: outbound.phoneNumberId,
    accessToken: outbound.accessToken,
  });
  if (!sent.ok) return { notified: false, error: sent.error };

  try {
    await upsertCustomerContact({
      storeId: store.id,
      phone,
      name: order.customerName,
      channel: "whatsapp",
      lang: order.customerLang,
    });
    const conv = await getOrCreateConversation(store.id, "whatsapp", phone);
    await appendConversationMessage(conv.id, {
      role: "shop",
      kind: "system",
      text: message,
      lang: order.customerLang,
    });
  } catch (err) {
    console.warn("[customer-notify] could not log status message", err);
  }
  return { notified: true };
}

export async function sendManualCustomerMessage(
  store: AuthStore,
  customer: Customer,
  text: string
): Promise<{ ok: true; messageId?: string }> {
  const clean = text.trim().slice(0, 1500);
  if (!clean) throw new SarvamError("Write a message first.", 400, "missing_message");
  const phone = normalizeCustomerPhone(customer.phone);
  if (!phone) throw new SarvamError("Customer phone number is missing.", 400, "missing_phone");
  const outbound = await resolveStoreOutbound(store);
  if (!outbound) {
    throw new SarvamError("The Shopline WhatsApp line is not connected.", 503, "whatsapp_not_connected");
  }
  const sent = await sendWhatsAppText({
    to: phone,
    body: clean,
    phoneNumberId: outbound.phoneNumberId,
    accessToken: outbound.accessToken,
  });
  if (!sent.ok) {
    throw new SarvamError(
      sent.error || "Could not send the WhatsApp message.",
      502,
      "whatsapp_send_failed"
    );
  }
  try {
    const conv = await getOrCreateConversation(store.id, "whatsapp", phone);
    await appendConversationMessage(conv.id, {
      role: "shop",
      kind: "text",
      text: clean,
      lang: customer.lang || store.ownerLang,
    });
    await upsertCustomerContact({
      storeId: store.id,
      phone,
      name: customer.name || null,
      channel: "whatsapp",
      lang: customer.lang || null,
    });
  } catch (err) {
    console.warn("[customer-notify] could not log manual message", err);
  }
  return { ok: true, messageId: sent.messageId };
}
