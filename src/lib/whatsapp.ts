export interface SharedWhatsAppConfig {
  phoneNumberId: string | null;
  number: string | null;
  accessToken: string | null;
  appSecret: string | null;
}

export function normalizeWhatsAppNumber(value?: string | null): string | null {
  const digits = (value || "").replace(/[^\d]/g, "");
  return digits || null;
}

export function sharedWhatsAppConfig(): SharedWhatsAppConfig {
  const phoneNumberId = process.env.WHATSAPP_SHARED_PHONE_NUMBER_ID?.trim() || null;
  const number = normalizeWhatsAppNumber(process.env.WHATSAPP_SHARED_NUMBER);
  const accessToken =
    process.env.WHATSAPP_SHARED_ACCESS_TOKEN?.trim() ||
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() ||
    null;
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || null;
  return { phoneNumberId, number, accessToken, appSecret };
}

export function isSharedWhatsAppPhoneNumberId(phoneNumberId: string): boolean {
  if (!phoneNumberId) return false;
  const shared = sharedWhatsAppConfig();
  return Boolean(shared.phoneNumberId && shared.phoneNumberId === phoneNumberId);
}

const GRAPH_VERSION = "v21.0";
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

export function whatsappToken(override?: string | null): string | null {
  return override?.trim() || process.env.WHATSAPP_ACCESS_TOKEN?.trim() || null;
}

export function whatsappDefaultPhoneNumberId(): string | null {
  return process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || null;
}

export function isWhatsAppConfigured(override?: {
  accessTokenSet?: boolean;
  phoneNumberId?: string | null;
}): boolean {
  const hasToken = Boolean(override?.accessTokenSet || process.env.WHATSAPP_ACCESS_TOKEN);
  const hasPhoneId = Boolean(override?.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID);
  return hasToken && hasPhoneId;
}

function phoneNumberIdOr(override?: string | null): string | null {
  return override?.trim() || whatsappDefaultPhoneNumberId();
}

export async function sendWhatsAppText({
  to,
  body,
  phoneNumberId,
  accessToken,
}: {
  to: string;
  body: string;
  phoneNumberId?: string | null;
  accessToken?: string | null;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const token = whatsappToken(accessToken);
  const id = phoneNumberIdOr(phoneNumberId);
  if (!token || !id) {
    console.warn("[whatsapp] send skipped: access token or phone number id missing");
    return { ok: false, error: "whatsapp_not_configured" };
  }
  try {
    const res = await fetch(`${GRAPH_BASE}/${id}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: to.replace(/^\+/, ""),
        type: "text",
        text: { preview_url: false, body: body.slice(0, 4000) },
      }),
    });
    const data = (await res.json()) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    };
    if (!res.ok) {
      console.error("[whatsapp] text send failed", res.status, data.error?.message);
      return { ok: false, error: data.error?.message || `status_${res.status}` };
    }
    return { ok: true, messageId: data.messages?.[0]?.id };
  } catch (err) {
    console.error("[whatsapp] text send error", err);
    return { ok: false, error: "network_error" };
  }
}

export async function sendWhatsAppAudio({
  to,
  audioDataUrl,
  phoneNumberId,
  accessToken,
  fileName = "reply.mp3",
}: {
  to: string;
  audioDataUrl: string;
  phoneNumberId?: string | null;
  accessToken?: string | null;
  fileName?: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const token = whatsappToken(accessToken);
  const id = phoneNumberIdOr(phoneNumberId);
  if (!token || !id) return { ok: false, error: "whatsapp_not_configured" };
  try {
    const match = audioDataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return { ok: false, error: "invalid_audio" };
    const mime = match[1];
    const buffer = Buffer.from(match[2], "base64");

    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("file", new Blob([new Uint8Array(buffer)], { type: mime }), fileName);
    const uploadRes = await fetch(`${GRAPH_BASE}/${id}/media`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const uploadData = (await uploadRes.json()) as { id?: string; error?: { message?: string } };
    if (!uploadRes.ok || !uploadData.id) {
      console.error("[whatsapp] audio upload failed", uploadRes.status, uploadData.error?.message);
      return { ok: false, error: uploadData.error?.message || "upload_failed" };
    }

    const res = await fetch(`${GRAPH_BASE}/${id}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: to.replace(/^\+/, ""),
        type: "audio",
        audio: { id: uploadData.id },
      }),
    });
    const data = (await res.json()) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    };
    if (!res.ok) {
      console.error("[whatsapp] audio send failed", res.status, data.error?.message);
      return { ok: false, error: data.error?.message || `status_${res.status}` };
    }
    return { ok: true, messageId: data.messages?.[0]?.id };
  } catch (err) {
    console.error("[whatsapp] audio send error", err);
    return { ok: false, error: "network_error" };
  }
}

export async function sendWhatsAppList({
  to,
  body,
  items,
  phoneNumberId,
  accessToken,
}: {
  to: string;
  body: string;
  items: { title: string; description?: string }[];
  phoneNumberId?: string | null;
  accessToken?: string | null;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const token = whatsappToken(accessToken);
  const id = phoneNumberIdOr(phoneNumberId);
  if (!token || !id) return { ok: false, error: "whatsapp_not_configured" };
  const rows = items
    .slice(0, 10)
    .map((item, idx) => ({
      id: `opt_${idx}`,
      title: item.title.trim().slice(0, 24),
      ...(item.description ? { description: item.description.trim().slice(0, 72) } : {}),
    }))
    .filter((r) => r.title.length > 0);
  if (rows.length === 0) {
    return sendWhatsAppText({ to, body, phoneNumberId, accessToken });
  }
  try {
    const res = await fetch(`${GRAPH_BASE}/${id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: to.replace(/^\+/, ""),
        type: "interactive",
        interactive: {
          type: "list",
          body: { text: body.slice(0, 1024) },
          action: {
            button: "Choose",
            sections: [{ title: "Options", rows }],
          },
        },
      }),
    });
    const data = (await res.json()) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    };
    if (!res.ok) {
      console.warn("[whatsapp] list send failed, falling back to text", res.status, data.error?.message);
      return sendWhatsAppText({ to, body, phoneNumberId, accessToken });
    }
    return { ok: true, messageId: data.messages?.[0]?.id };
  } catch (err) {
    console.error("[whatsapp] list send error", err);
    return sendWhatsAppText({ to, body, phoneNumberId, accessToken });
  }
}

export async function sendWhatsAppTemplate({
  to,
  templateName,
  languageCode = "en",
  bodyParams,
  phoneNumberId,
  accessToken,
}: {
  to: string;
  templateName: string;
  languageCode?: string;
  bodyParams: string[];
  phoneNumberId?: string | null;
  accessToken?: string | null;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const token = whatsappToken(accessToken);
  const id = phoneNumberIdOr(phoneNumberId);
  if (!token || !id) return { ok: false, error: "whatsapp_not_configured" };
  try {
    const res = await fetch(`${GRAPH_BASE}/${id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: to.replace(/^\+/, ""),
        type: "template",
        template: {
          name: templateName,
          language: { code: languageCode },
          components: [
            {
              type: "body",
              parameters: bodyParams.map((text) => ({ type: "text", text: String(text).slice(0, 1024) })),
            },
          ],
        },
      }),
    });
    const data = (await res.json()) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    };
    if (!res.ok) {
      console.error("[whatsapp] template send failed", res.status, data.error?.message);
      return { ok: false, error: data.error?.message || `status_${res.status}` };
    }
    return { ok: true, messageId: data.messages?.[0]?.id };
  } catch (err) {
    console.error("[whatsapp] template send error", err);
    return { ok: false, error: "network_error" };
  }
}

export interface WhatsAppConnectionCheck {
  ok: boolean;
  phoneNumber?: string;
  verifiedName?: string;
  qualityRating?: string;
  error?: string;
  code?: number;
  status?: number;
}

export async function checkWhatsAppConnection({
  accessToken,
  phoneNumberId,
}: {
  accessToken?: string | null;
  phoneNumberId?: string | null;
}): Promise<WhatsAppConnectionCheck> {
  const token = whatsappToken(accessToken);
  const id = phoneNumberIdOr(phoneNumberId);
  if (!token) return { ok: false, error: "Access token is missing." };
  if (!id) return { ok: false, error: "WhatsApp phone number ID is missing." };
  try {
    const res = await fetch(
      `${GRAPH_BASE}/${encodeURIComponent(id)}?fields=display_phone_number,verified_name,quality_rating`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = (await res.json().catch(() => ({}))) as {
      display_phone_number?: string;
      verified_name?: string;
      quality_rating?: string;
      error?: { message?: string; code?: number };
    };
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: data.error?.message || `WhatsApp Graph API error (${res.status})`,
        code: data.error?.code,
      };
    }
    return {
      ok: true,
      phoneNumber: data.display_phone_number,
      verifiedName: data.verified_name,
      qualityRating: data.quality_rating,
    };
  } catch (err) {
    console.error("[whatsapp] connection check error", err);
    return { ok: false, error: "Could not reach the WhatsApp Graph API." };
  }
}

export async function downloadWhatsAppMedia(
  mediaId: string,
  accessToken?: string | null
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const token = whatsappToken(accessToken);
  if (!token) {
    console.warn("[whatsapp] cannot download media without an access token");
    return null;
  }
  try {
    const metaRes = await fetch(`${GRAPH_BASE}/${mediaId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!metaRes.ok) {
      console.error("[whatsapp] media meta failed", metaRes.status);
      return null;
    }
    const meta = (await metaRes.json()) as { url?: string; mime_type?: string };
    if (!meta.url) return null;
    const fileRes = await fetch(meta.url, { headers: { Authorization: `Bearer ${token}` } });
    if (!fileRes.ok) {
      console.error("[whatsapp] media download failed", fileRes.status);
      return null;
    }
    const buffer = Buffer.from(await fileRes.arrayBuffer());
    if (buffer.length > 25 * 1024 * 1024) {
      console.warn("[whatsapp] media too large, skipping", buffer.length);
      return null;
    }
    return { buffer, mimeType: meta.mime_type || "audio/ogg" };
  } catch (err) {
    console.error("[whatsapp] media download error", err);
    return null;
  }
}
