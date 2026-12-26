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
    return { buffer, mimeType: meta.mime_type || "audio/ogg" };
  } catch (err) {
    console.error("[whatsapp] media download error", err);
    return null;
  }
}
