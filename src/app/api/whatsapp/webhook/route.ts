import crypto from "node:crypto";
import { waitUntil } from "@vercel/functions";
import {
  formatOrderAlertBlock,
  runConversationTurnBlock,
  transcribeVoiceNoteBlock,
} from "@/lib/blocks";
import { formatMoney } from "@/lib/catalog";
import { getAuthStoreByPhoneNumberIdSafe } from "@/lib/store-lookup";
import {
  downloadWhatsAppMedia,
  sendWhatsAppAudio,
  sendWhatsAppList,
  sendWhatsAppTemplate,
  sendWhatsAppText,
} from "@/lib/whatsapp";
import {
  checkRateLimit,
  claimWhatsAppInboundMessage,
  getStoreWhatsAppSecrets,
} from "@/lib/repo";
import { textToSpeech } from "@/lib/sarvam";
import type { AuthStore } from "@/lib/auth";

export const maxDuration = 60;

interface WaMessage {
  from?: string;
  id?: string;
  type?: string;
  text?: { body?: string };
  audio?: { id?: string; mime_type?: string; voice?: boolean };
  interactive?: {
    button_reply?: { id?: string; title?: string };
    list_reply?: { id?: string; title?: string; description?: string };
  };
  button?: { text?: string };
}

interface WaPayload {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        metadata?: { phone_number_id?: string };
        contacts?: { wa_id?: string; profile?: { name?: string } }[];
        messages?: WaMessage[];
      };
    }[];
  }[];
}

interface StoreSecrets {
  accessToken: string | null;
  appSecret: string | null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (mode === "subscribe" && token && expected && token === expected && challenge) {
    return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

function verifySignature(rawBody: string, signatureHeader: string | null, secret: string | null): boolean {
  if (!secret) return true;
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const received = signatureHeader.slice("sha256=".length);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(received, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function digitsOnly(value: string | null | undefined): string {
  return (value || "").replace(/[^\d]/g, "");
}

async function sendOrderAlert(
  store: AuthStore,
  phoneNumberId: string | undefined,
  secrets: StoreSecrets,
  order: NonNullable<Awaited<ReturnType<typeof runConversationTurnBlock>>["order"]>,
  customerPhone: string
) {
  if (!store.whatsappNotifyNumber) return;
  const ownerDigits = digitsOnly(store.whatsappNotifyNumber);
  if (ownerDigits && ownerDigits === digitsOnly(customerPhone)) return;
  const waPhoneId = store.whatsappPhoneNumberId || phoneNumberId;

  const templateName = process.env.WHATSAPP_ORDER_ALERT_TEMPLATE?.trim();
  if (templateName) {
    const languageCode = process.env.WHATSAPP_ORDER_ALERT_TEMPLATE_LANG?.trim() || "en";
    const itemsLine = order.items.map((i) => `${i.name} x${i.qty}`).join(", ");
    const sent = await sendWhatsAppTemplate({
      to: store.whatsappNotifyNumber,
      templateName,
      languageCode,
      bodyParams: [order.code, order.customerName, formatMoney(order.total), itemsLine],
      phoneNumberId: waPhoneId,
      accessToken: secrets.accessToken,
    });
    if (sent.ok) return;
    console.warn("[whatsapp] owner template failed, trying free-form text", sent.error);
  }

  await sendWhatsAppText({
    to: store.whatsappNotifyNumber,
    body: formatOrderAlertBlock(order),
    phoneNumberId: waPhoneId,
    accessToken: secrets.accessToken,
  });
}

async function processPayload(
  payload: WaPayload,
  storeCache: Map<string, AuthStore | null>,
  secretsCache: Map<string, StoreSecrets>
) {
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      const value = change.value;
      const phoneNumberId = value?.metadata?.phone_number_id;
      if (!phoneNumberId) continue;

      const store =
        storeCache.get(phoneNumberId) ?? (await getAuthStoreByPhoneNumberIdSafe(phoneNumberId));
      storeCache.set(phoneNumberId, store);
      if (!store) {
        console.warn("[whatsapp] no store mapped for phone_number_id", phoneNumberId);
        continue;
      }
      let secrets = secretsCache.get(store.id);
      if (!secrets) {
        secrets = await getStoreWhatsAppSecrets(store.id);
        secretsCache.set(store.id, secrets);
      }
      const waPhoneId = store.whatsappPhoneNumberId || phoneNumberId;

      const contactMap = new Map<string, string>();
      for (const c of value?.contacts ?? []) {
        if (c.wa_id) contactMap.set(c.wa_id, c.profile?.name || "Customer");
      }

      for (const msg of value?.messages ?? []) {
        try {
          const from = (msg.from || "").trim();
          if (!from) continue;

          if (msg.id) {
            const claimed = await claimWhatsAppInboundMessage(store.id, msg.id, from);
            if (!claimed) {
              console.log("[whatsapp] duplicate inbound skipped", msg.id);
              continue;
            }
          }

          const inboundLimit = await checkRateLimit(`wa_in:${store.id}:${from}`, 30, 60);
          if (!inboundLimit.allowed) {
            console.warn("[whatsapp] inbound rate limit reached", from);
            continue;
          }

          const customerName = contactMap.get(from) || "Customer";
          const msgType = msg.type || "";
          let messageText = "";
          let detectedLang: string | null = null;
          let kind: "text" | "voice" = "text";
          let wasVoice = false;

          if (msgType === "text" && msg.text?.body) {
            messageText = msg.text.body.trim();
          } else if (msgType === "interactive") {
            messageText = (
              msg.interactive?.button_reply?.title ||
              msg.interactive?.list_reply?.title ||
              ""
            ).trim();
          } else if (msgType === "button" && msg.button?.text) {
            messageText = msg.button.text.trim();
          } else if ((msgType === "audio" || msgType === "voice") && msg.audio?.id) {
            const media = await downloadWhatsAppMedia(msg.audio.id, secrets.accessToken);
            if (!media) {
              await sendWhatsAppText({
                to: from,
                body: "Sorry, I couldn't download that voice note. Please send it again, or type your order.",
                phoneNumberId: waPhoneId,
                accessToken: secrets.accessToken,
              });
              continue;
            }
            const ext = media.mimeType.includes("mp4")
              ? "m4a"
              : media.mimeType.includes("mpeg")
              ? "mp3"
              : "ogg";
            const file = new File([new Uint8Array(media.buffer)], `whatsapp-voice.${ext}`, {
              type: media.mimeType,
            });
            const stt = await transcribeVoiceNoteBlock({ store, audio: file });
            messageText = (stt.transcript || "").trim();
            detectedLang = stt.language_code || null;
            kind = "voice";
            wasVoice = true;
          } else if (msgType === "reaction" || msgType === "system" || msgType === "request_welcome") {
            continue;
          } else {
            await sendWhatsAppText({
              to: from,
              body: "I can only read voice notes and text right now. Please send your order as a voice note or type it here.",
              phoneNumberId: waPhoneId,
              accessToken: secrets.accessToken,
            });
            continue;
          }

          messageText = messageText.slice(0, 1500);
          if (!messageText) continue;

          const result = await runConversationTurnBlock({
            store,
            channel: "whatsapp",
            localKey: from,
            message: messageText,
            detectedLang,
            kind,
            customerPhone: from,
            customerName,
            autoDetectLanguage: true,
          });

          const suggestions = result.turn.suggestions ?? [];
          const textSent =
            suggestions.length > 0
              ? await sendWhatsAppList({
                  to: from,
                  body: result.turn.reply,
                  items: suggestions.map((s) => ({ title: s })),
                  phoneNumberId: waPhoneId,
                  accessToken: secrets.accessToken,
                })
              : await sendWhatsAppText({
                  to: from,
                  body: result.turn.reply,
                  phoneNumberId: waPhoneId,
                  accessToken: secrets.accessToken,
                });

          if (wasVoice && textSent.ok) {
            try {
              const audio = await textToSpeech({
                text: result.turn.reply,
                languageCode: result.turn.replyLang,
              });
              await sendWhatsAppAudio({
                to: from,
                audioDataUrl: audio.audio,
                phoneNumberId: waPhoneId,
                accessToken: secrets.accessToken,
              });
            } catch (err) {
              console.warn("[whatsapp] voice reply failed, text already sent", err);
            }
          }

          if (result.order) {
            await sendOrderAlert(store, phoneNumberId, secrets, result.order, from);
          }
        } catch (err) {
          console.error("[whatsapp] message processing failed", err);
        }
      }
    }
  }
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  let payload: WaPayload;
  try {
    payload = JSON.parse(rawBody) as WaPayload;
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  let appSecret: string | null = process.env.WHATSAPP_APP_SECRET || null;
  const secretsCache = new Map<string, StoreSecrets>();
  const storeCache = new Map<string, AuthStore | null>();

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      const value = change.value;
      const phoneNumberId = value?.metadata?.phone_number_id;
      if (!phoneNumberId || !(value?.messages?.length)) continue;
      if (!storeCache.has(phoneNumberId)) {
        storeCache.set(phoneNumberId, await getAuthStoreByPhoneNumberIdSafe(phoneNumberId));
      }
      const store = storeCache.get(phoneNumberId);
      if (store && !secretsCache.has(store.id)) {
        const secrets = await getStoreWhatsAppSecrets(store.id);
        secretsCache.set(store.id, secrets);
        if (secrets.appSecret) appSecret = secrets.appSecret;
      }
    }
  }

  if (!verifySignature(rawBody, request.headers.get("x-hub-signature-256"), appSecret)) {
    return new Response("Invalid signature", { status: 401 });
  }

  const task = processPayload(payload, storeCache, secretsCache).catch((err) => {
    console.error("[whatsapp] webhook processing failed", err);
  });
  try {
    waitUntil(task);
  } catch {
    await task;
  }
  return new Response("EVENT_RECEIVED", { status: 200 });
}
