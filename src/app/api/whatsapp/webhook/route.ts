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
  isSharedWhatsAppPhoneNumberId,
  sendWhatsAppAudio,
  sendWhatsAppList,
  sendWhatsAppTemplate,
  sendWhatsAppText,
  sharedWhatsAppConfig,
} from "@/lib/whatsapp";
import {
  checkRateLimit,
  claimWhatsAppInboundMessage,
  getSharedWhatsAppRoute,
  getStoreBySlug,
  getStoreWhatsAppSecrets,
  setCustomerOptInByPhone,
  setSharedWhatsAppRoute,
  upsertCustomerContact,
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
        metadata?: { phone_number_id?: string; display_phone_number?: string };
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

const SHOP_CODE_BRACKET_RE = /\[\s*shop\s*:\s*([a-z0-9][a-z0-9-]{0,40})\s*\]/i;
const SHOP_CODE_BARE_RE = /^\s*shop\s*:\s*([a-z0-9][a-z0-9-]{0,40})\s*$/i;
const SHARED_HELP =
  "Hi from Shopline! Please open your shop's Shopline WhatsApp link or send its shop code (for example: *shop:demo*) so I know which shop you want to order from.";
const SHOP_NOT_FOUND =
  "I couldn't find that shop code. Please open your shop's Shopline WhatsApp link or check the shop code.";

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
  if (!secret) {
    console.error("[whatsapp] webhook signature secret is not configured; rejecting request");
    return false;
  }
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

function stripShopCode(input: string): { text: string; code: string | null } {
  let match = input.match(SHOP_CODE_BRACKET_RE);
  if (!match) match = input.match(SHOP_CODE_BARE_RE);
  if (!match) return { text: input, code: null };
  const code = match[1].toLowerCase();
  const cleaned = input
    .replace(SHOP_CODE_BRACKET_RE, " ")
    .replace(/\s+([.,!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return { text: cleaned || "Hi", code };
}

function sharedReplyBody(storeName: string, body: string): string {
  return `*${storeName}*\n${body}`;
}

async function sendOrderAlert(
  store: AuthStore,
  phoneNumberId: string,
  accessToken: string | null,
  order: NonNullable<Awaited<ReturnType<typeof runConversationTurnBlock>>["order"]>,
  customerPhone: string
) {
  if (!store.whatsappNotifyNumber) return;
  const ownerDigits = digitsOnly(store.whatsappNotifyNumber);
  if (ownerDigits && ownerDigits === digitsOnly(customerPhone)) return;

  const templateName = process.env.WHATSAPP_ORDER_ALERT_TEMPLATE?.trim();
  if (templateName) {
    const languageCode = process.env.WHATSAPP_ORDER_ALERT_TEMPLATE_LANG?.trim() || "en";
    const itemsLine = order.items.map((i) => `${i.name} x${i.qty}`).join(", ");
    const sent = await sendWhatsAppTemplate({
      to: store.whatsappNotifyNumber,
      templateName,
      languageCode,
      bodyParams: [order.code, order.customerName, formatMoney(order.total), itemsLine],
      phoneNumberId,
      accessToken,
    });
    if (sent.ok) return;
    console.warn("[whatsapp] owner template failed, trying free-form text", sent.error);
  }

  await sendWhatsAppText({
    to: store.whatsappNotifyNumber,
    body: formatOrderAlertBlock(order),
    phoneNumberId,
    accessToken,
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

      const sharedMode = isSharedWhatsAppPhoneNumberId(phoneNumberId);
      const sharedLine = sharedMode ? sharedWhatsAppConfig() : null;
      if (sharedMode && !sharedLine?.phoneNumberId) {
        console.warn("[whatsapp] shared line phone number id missing");
        continue;
      }

      let fixedStore: AuthStore | null = null;
      let fixedSecrets: StoreSecrets = { accessToken: null, appSecret: null };
      if (!sharedMode) {
        fixedStore =
          storeCache.get(phoneNumberId) ?? (await getAuthStoreByPhoneNumberIdSafe(phoneNumberId));
        storeCache.set(phoneNumberId, fixedStore);
        if (!fixedStore) {
          console.warn("[whatsapp] no store mapped for phone_number_id", phoneNumberId);
          continue;
        }
        const cached = secretsCache.get(fixedStore.id);
        if (cached) {
          fixedSecrets = cached;
        } else {
          fixedSecrets = await getStoreWhatsAppSecrets(fixedStore.id);
          secretsCache.set(fixedStore.id, fixedSecrets);
        }
      }

      const contactMap = new Map<string, string>();
      for (const c of value?.contacts ?? []) {
        if (c.wa_id) contactMap.set(c.wa_id, c.profile?.name || "Customer");
      }

      for (const msg of value?.messages ?? []) {
        try {
          const from = (msg.from || "").trim();
          if (!from) continue;

          if (msg.id) {
            const claimed = await claimWhatsAppInboundMessage(
              sharedMode ? null : fixedStore!.id,
              msg.id,
              from
            );
            if (!claimed) {
              console.log("[whatsapp] duplicate inbound skipped", msg.id);
              continue;
            }
          }

          const limitKey = `wa_in:${sharedMode ? "shared" : fixedStore!.id}:${from}`;
          const inboundLimit = await checkRateLimit(limitKey, 30, 60);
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
          let targetStore: AuthStore | null = fixedStore;
          let outToken: string | null = sharedMode ? sharedLine!.accessToken : fixedSecrets.accessToken;
          let outPhoneId: string | null = sharedMode
            ? sharedLine!.phoneNumberId
            : fixedStore!.whatsappPhoneNumberId || phoneNumberId;

          if (msgType === "text" || msgType === "interactive" || msgType === "button") {
            if (msgType === "text") {
              messageText = (msg.text?.body || "").trim();
            } else if (msgType === "interactive") {
              messageText = (
                msg.interactive?.button_reply?.title ||
                msg.interactive?.list_reply?.title ||
                ""
              ).trim();
            } else {
              messageText = (msg.button?.text || "").trim();
            }

            if (sharedMode) {
              const parsed = stripShopCode(messageText);
              if (parsed.code) {
                messageText = parsed.text;
                const found = await getStoreBySlug(parsed.code);
                if (!found) {
                  await sendWhatsAppText({
                    to: from,
                    body: SHOP_NOT_FOUND,
                    phoneNumberId: outPhoneId,
                    accessToken: outToken,
                  });
                  continue;
                }
                targetStore = found;
                await setSharedWhatsAppRoute(from, found.id).catch((err) =>
                  console.warn("[whatsapp] shared route save failed", err)
                );
              } else {
                targetStore = await getSharedWhatsAppRoute(from);
                if (!targetStore) {
                  await sendWhatsAppText({
                    to: from,
                    body: SHARED_HELP,
                    phoneNumberId: outPhoneId,
                    accessToken: outToken,
                  });
                  continue;
                }
              }
              outToken = sharedLine!.accessToken;
              outPhoneId = sharedLine!.phoneNumberId;
            }
          } else if (msgType === "audio" || msgType === "voice") {
            if (sharedMode) {
              targetStore = await getSharedWhatsAppRoute(from);
              if (!targetStore) {
                await sendWhatsAppText({
                  to: from,
                  body: SHARED_HELP,
                  phoneNumberId: outPhoneId,
                  accessToken: outToken,
                });
                continue;
              }
              outToken = sharedLine!.accessToken;
              outPhoneId = sharedLine!.phoneNumberId;
            }
            if (!msg.audio?.id) continue;

            const media = await downloadWhatsAppMedia(msg.audio.id, outToken);
            if (!media) {
              await sendWhatsAppText({
                to: from,
                body: "Sorry, I couldn't download that voice note. Please send it again, or type your order.",
                phoneNumberId: outPhoneId,
                accessToken: outToken,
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
            const stt = await transcribeVoiceNoteBlock({ store: targetStore!, audio: file });
            messageText = (stt.transcript || "").trim();
            detectedLang = stt.language_code || null;
            kind = "voice";
            wasVoice = true;
          } else if (msgType === "reaction" || msgType === "system" || msgType === "request_welcome") {
            continue;
          } else {
            if (sharedMode) {
              targetStore = await getSharedWhatsAppRoute(from);
              if (!targetStore) {
                await sendWhatsAppText({
                  to: from,
                  body: SHARED_HELP,
                  phoneNumberId: outPhoneId,
                  accessToken: outToken,
                });
                continue;
              }
              outToken = sharedLine!.accessToken;
              outPhoneId = sharedLine!.phoneNumberId;
            }
            await sendWhatsAppText({
              to: from,
              body: "I can only read voice notes and text right now. Please send your order as a voice note or type it here.",
              phoneNumberId: outPhoneId,
              accessToken: outToken,
            });
            continue;
          }

          if (!targetStore) continue;
          if (!outPhoneId) outPhoneId = targetStore.whatsappPhoneNumberId || phoneNumberId;
          if (!outToken && !sharedMode) outToken = fixedSecrets.accessToken;

          messageText = messageText.slice(0, 1500);
          if (!messageText) continue;

          // WhatsApp opt-out / opt-in commands (keeps promotional messages compliant).
          const command = messageText.trim().toLowerCase();
          if (["stop", "unsubscribe", "band karo"].includes(command)) {
            await setCustomerOptInByPhone(targetStore.id, from, false, customerName);
            await sendWhatsAppText({
              to: from,
              body: sharedMode
                ? sharedReplyBody(targetStore.name, "You have opted out of promotional messages from this shop.")
                : "You have opted out of promotional messages from this shop.",
              phoneNumberId: outPhoneId,
              accessToken: outToken,
            });
            continue;
          }
          if (["start", "subscribe", "unstop"].includes(command)) {
            await setCustomerOptInByPhone(targetStore.id, from, true, customerName);
            await sendWhatsAppText({
              to: from,
              body: sharedMode
                ? sharedReplyBody(targetStore.name, "You are subscribed again to updates from this shop.")
                : "You are subscribed again to updates from this shop.",
              phoneNumberId: outPhoneId,
              accessToken: outToken,
            });
            continue;
          }

          const result = await runConversationTurnBlock({
            store: targetStore,
            channel: "whatsapp",
            localKey: from,
            message: messageText,
            detectedLang,
            kind,
            customerPhone: from,
            customerName,
            autoDetectLanguage: true,
          });

          await upsertCustomerContact({
            storeId: targetStore.id,
            phone: from,
            name: result.order?.customerName || customerName,
            whatsappName: customerName,
            channel: "whatsapp",
            lang: result.customerLang,
          }).catch(() => undefined);

          const suggestions = result.turn.suggestions ?? [];
          const replyBody = sharedMode
            ? sharedReplyBody(targetStore.name, result.turn.reply)
            : result.turn.reply;
          const textSent =
            suggestions.length > 0
              ? await sendWhatsAppList({
                  to: from,
                  body: replyBody,
                  items: suggestions.map((s) => ({ title: s })),
                  phoneNumberId: outPhoneId,
                  accessToken: outToken,
                })
              : await sendWhatsAppText({
                  to: from,
                  body: replyBody,
                  phoneNumberId: outPhoneId,
                  accessToken: outToken,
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
                phoneNumberId: outPhoneId,
                accessToken: outToken,
              });
            } catch (err) {
              console.warn("[whatsapp] voice reply failed, text already sent", err);
            }
          }

          if (result.order) {
            await sendOrderAlert(targetStore, outPhoneId, outToken, result.order, from);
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
      if (isSharedWhatsAppPhoneNumberId(phoneNumberId)) continue;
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
