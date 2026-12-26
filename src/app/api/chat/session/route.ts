import { NextResponse } from "next/server";
import {
  countProducts,
  ensureDemoStore,
  getConversationMessages,
  getConversationOrders,
  getOrCreateConversation,
  getStoreBySlug,
} from "@/lib/repo";
import { errorResponse, SarvamError } from "@/lib/sarvam";
import { attachVisitorCookie, resolveVisitor } from "@/lib/visitor";

export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const slug = (url.searchParams.get("store") || "demo").trim();
    let store = await getStoreBySlug(slug);
    if (!store && slug === "demo") store = (await ensureDemoStore()).store;
    if (!store) throw new SarvamError("This shop link is not valid.", 404, "store_not_found");

    const { id: visitorId, isNew } = await resolveVisitor();
    const conversation = await getOrCreateConversation(store.id, "web", visitorId);
    const [messages, orders, productCount] = await Promise.all([
      getConversationMessages(conversation.id, 120),
      getConversationOrders(store.id, conversation.id),
      countProducts(store.id),
    ]);

    const response = NextResponse.json({
      ok: true,
      conversationId: conversation.id,
      store: {
        id: store.id,
        slug: store.slug,
        name: store.name,
        ownerLang: store.ownerLang,
      },
      messages,
      orders,
      productCount,
      draft: conversation.draft,
      suggestions: conversation.suggestions,
      customerName: conversation.customerName,
      customerLang: conversation.customerLang,
    });
    if (isNew) attachVisitorCookie(response, visitorId);
    return response;
  } catch (err) {
    return errorResponse(err);
  }
}
