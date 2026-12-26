import { getAuth, unauthorized } from "@/lib/auth";
import { processIncomingMessage } from "@/lib/chat-service";
import { checkRateLimit, getOrCreateConversation } from "@/lib/repo";
import { errorResponse, SarvamError } from "@/lib/sarvam";
import { clientIp } from "@/lib/auth";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const limit = await checkRateLimit(`va_sim:${auth.store.id}:${clientIp(request)}`, 20, 60);
    if (!limit.allowed) throw new SarvamError("Too many test calls. Please wait a minute.", 429, "rate_limited");

    const body = (await request.json()) as { message?: string; phone?: string; name?: string };
    const message = (body.message ?? "").trim();
    if (!message) throw new SarvamError("Message is required.", 400, "missing_message");
    if (message.length > 1000) throw new SarvamError("Message is too long.", 400, "message_too_long");

    const phone = (body.phone || "919000000001").replace(/[^\d]/g, "");
    const name = (body.name || "Call Customer").trim();
    const conversation = await getOrCreateConversation(auth.store.id, "call", `sim:${phone}`);
    const result = await processIncomingMessage({
      store: auth.store,
      conversation,
      message,
      kind: "text",
      channel: "call",
      customerPhone: phone,
      customerName: name,
    });
    return Response.json({
      ok: true,
      simulated: true,
      reply: result.turn.reply,
      replyLang: result.turn.replyLang,
      action: result.turn.action,
      suggestions: result.turn.suggestions,
      order: result.order,
      conversationId: conversation.id,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
