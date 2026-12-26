import crypto from "node:crypto";
import { processIncomingMessage } from "@/lib/chat-service";
import { formatMoney } from "@/lib/catalog";
import { getAuthStoreByPhoneNumberIdSafe } from "@/lib/store-lookup";
import {
  downloadWhatsAppMedia,
  sendWhatsAppAudio,
  sendWhatsAppText,
} from "@/lib/whatsapp";
import { getOrCreateConversation } from "@/lib/repo";
import { speechToText, textToSpeech } from "@/lib/sarvam";
import type { AuthStore } from "@/lib/auth";

export const maxDuration = 60;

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

function verifySignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true; // signature enforcement only when secret is configured
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const received = signatureHeader.slice("sha256=".length);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(received, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

interface WaMessage {
  from?: string;
  id?: string;
  type?: string;
  text?: { body?: string };
  audio?: { id?: string; mime_type?: string; voice?: boolean };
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

async function notifyShop(
  store: AuthStore,
  phoneNumberId: string | undefined,
  text: string
) {
  if (!store.whatsappNotifyNumber) return;
  await sendWhatsAppText({
    to: store.whatsappNotifyNumber,
    body: text,
    phoneNumberId: store.whatsappPhoneNumberId || phoneNumberId,
  });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!verifySignature(rawBody, request.headers.get("x-hub-signature-256"))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let payload: WaPayload;
  try {
    payload = JSON.parse(rawBody) as WaPayload;
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  // Always ack quickly; process inline (maxDuration 60) but catch all errors.
  try {
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== "messages") continue;
        const value = change.value;
        const phoneNumberId = value?.metadata?.phone_number_id;
        if (!phoneNumberId) continue;
        const store = await getAuthStoreByPhoneNumberIdSafe(phoneNumberId);
        if (!store) {
          console.warn("[whatsapp] no store mapped for phone_number_id", phoneNumberId);
          continue;
        }
        const contactMap = new Map<string, string>();
        for (const c of value?.contacts ?? []) {
          if (c.wa_id) contactMap.set(c.wa_id, c.profile?.name || "Customer");
        }

        for (const msg of value?.messages ?? []) {
          try {
            const from = (msg.from || "").trim();
            if (!from) continue;
            const customerName = contactMap.get(from) || "Customer";
            let messageText = "";
            let detectedLang: string | null = null;
            let kind: "text" | "voice" = "text";
            let wasVoice = false;

            if (msg.type === "text" && msg.text?.body) {
              messageText = msg.text.body.trim();
            } else if ((msg.type === "audio" || msg.type === "voice") && msg.audio?.id) {
              const media = await downloadWhatsAppMedia(msg.audio.id);
              if (!media) {
                await sendWhatsAppText({
                  to: from,
                  body: "Sorry, I couldn't download that voice note. Please send it again.",
                  phoneNumberId: store.whatsappPhoneNumberId || phoneNumberId,
                });
                continue;
              }
              const ext = media.mimeType.includes("mp4") ? "m4a" : media.mimeType.includes("mpeg") ? "mp3" : "ogg";
              const file = new File([new Uint8Array(media.buffer)], `whatsapp-voice.${ext}`, {
                type: media.mimeType,
              });
              const stt = await speechToText(file);
              messageText = (stt.transcript || "").trim();
              detectedLang = stt.language_code || null;
              kind = "voice";
              wasVoice = true;
            } else {
              continue;
            }

            if (!messageText) continue;

            const conversation = await getOrCreateConversation(store.id, "whatsapp", from);
            const result = await processIncomingMessage({
              store,
              conversation,
              message: messageText,
              detectedLang,
              kind,
              channel: "whatsapp",
              customerPhone: from,
              customerName,
            });

            const waPhoneId = store.whatsappPhoneNumberId || phoneNumberId;
            const textSent = await sendWhatsAppText({
              to: from,
              body: result.turn.reply,
              phoneNumberId: waPhoneId,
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
                });
              } catch (err) {
                console.warn("[whatsapp] voice reply failed, text already sent", err);
              }
            }

            if (result.order) {
              const lines = result.order.items
                .map((i) => `• ${i.name} ×${i.qty} — ${formatMoney(i.total)}`)
                .join("\n");
              const summary = `🔔 New WhatsApp order ${result.order.code}\n${result.order.customerName} · ${formatMoney(result.order.total)}\n${lines}${result.order.shopNote ? `\n\nShop note: ${result.order.shopNote}` : ""}`;
              await notifyShop(store, phoneNumberId, summary);
            }
          } catch (err) {
            console.error("[whatsapp] message processing failed", err);
          }
        }
      }
    }
  } catch (err) {
    console.error("[whatsapp] webhook processing failed", err);
  }

  return new Response("EVENT_RECEIVED", { status: 200 });
}
