import { NextResponse } from "next/server";
import { clientIp } from "@/lib/auth";
import { processIncomingMessage } from "@/lib/chat-service";
import { isSupportedLang } from "@/lib/language";
import {
  checkRateLimit,
  ensureDemoStore,
  getOrCreateConversation,
  getStoreBySlug,
} from "@/lib/repo";
import { errorResponse, SarvamError } from "@/lib/sarvam";
import { attachVisitorCookie, resolveVisitor } from "@/lib/visitor";

export const maxDuration = 60;

interface ChatTurnBody {
  store?: string;
  message?: string;
  detectedLang?: string | null;
  kind?: "text" | "voice";
  customerLang?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ChatTurnBody;
    const message = (body.message ?? "").trim();
    if (!message) throw new SarvamError("Please say or type something.", 400, "missing_message");
    if (message.length > 1500) throw new SarvamError("Message is too long.", 400, "message_too_long");

    const slug = (body.store || "demo").trim();
    let store = await getStoreBySlug(slug);
    if (!store && slug === "demo") store = (await ensureDemoStore()).store;
    if (!store) throw new SarvamError("This shop link is not valid.", 404, "store_not_found");

    const limit = await checkRateLimit(`chat:${store.id}:${clientIp(request)}`, 30, 60);
    if (!limit.allowed) {
      throw new SarvamError("You're sending messages too quickly. Please wait a moment.", 429, "rate_limited");
    }

    const { id: visitorId, isNew } = await resolveVisitor();
    const conversation = await getOrCreateConversation(store.id, "web", visitorId);
    const effectiveConversation = isSupportedLang(body.customerLang)
      ? { ...conversation, customerLang: body.customerLang }
      : conversation;
    const result = await processIncomingMessage({
      store,
      conversation: effectiveConversation,
      message,
      detectedLang: body.detectedLang,
      kind: body.kind === "voice" ? "voice" : "text",
      channel: "web",
    });

    const response = NextResponse.json({
      ok: true,
      ...result,
      store: { id: store.id, slug: store.slug, name: store.name, ownerLang: store.ownerLang },
    });
    if (isNew) attachVisitorCookie(response, visitorId);
    return response;
  } catch (err) {
    return errorResponse(err);
  }
}
