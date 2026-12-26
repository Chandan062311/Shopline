import { processIncomingMessage } from "@/lib/chat-service";
import { checkRateLimit, getOrCreateConversation, getStoreByVoiceAgentToken } from "@/lib/repo";
import { errorResponse, SarvamError } from "@/lib/sarvam";

export const maxDuration = 60;

interface ToolBody {
  token?: string;
  message?: string;
  transcript?: string;
  text?: string;
  from?: string;
  phone?: string;
  call_id?: string;
  name?: string;
  customer_name?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ToolBody;
    const authHeader = request.headers.get("authorization") || "";
    const token = (
      request.headers.get("x-shopline-token") ||
      authHeader.replace(/^Bearer\s+/i, "") ||
      body.token ||
      ""
    ).trim();
    const store = await getStoreByVoiceAgentToken(token);
    if (!store) throw new SarvamError("Invalid voice agent token.", 401, "invalid_agent_token");

    const limit = await checkRateLimit(`va:${store.id}`, 60, 60);
    if (!limit.allowed) throw new SarvamError("Too many voice agent requests.", 429, "rate_limited");

    const message = (body.message || body.transcript || body.text || "").trim();
    if (!message) throw new SarvamError("Missing message or transcript.", 400, "missing_message");
    if (message.length > 1500) throw new SarvamError("Message is too long.", 400, "message_too_long");

    const callerRaw = (body.from || body.phone || body.call_id || "voice-call").trim();
    const caller = callerRaw.replace(/[^\w+]/g, "").slice(0, 48) || "voice-call";
    const customerName = (body.name || body.customer_name || "Call Customer").trim().slice(0, 60);

    const conversation = await getOrCreateConversation(store.id, "call", caller);
    const result = await processIncomingMessage({
      store,
      conversation,
      message,
      kind: "text",
      channel: "call",
      customerPhone: caller,
      customerName,
    });

    return Response.json({
      ok: true,
      reply: result.turn.reply,
      reply_lang: result.turn.replyLang,
      action: result.turn.action,
      suggestions: result.turn.suggestions ?? [],
      order: result.order
        ? {
            id: result.order.id,
            code: result.order.code,
            total: result.order.total,
            items: result.order.items.map((i) => ({
              name: i.name,
              qty: i.qty,
              unit: i.unit,
              total: i.total,
            })),
          }
        : null,
      conversationId: result.conversationId,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
