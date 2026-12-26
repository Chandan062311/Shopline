import { NextResponse } from "next/server";
import { getOrCreateConversation, getStoreBySlug, resetConversation } from "@/lib/repo";
import { errorResponse, SarvamError } from "@/lib/sarvam";
import { attachVisitorCookie, resolveVisitor } from "@/lib/visitor";

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { store?: string };
    const slug = (body.store || "demo").trim();
    const store = await getStoreBySlug(slug);
    if (!store) throw new SarvamError("This shop link is not valid.", 404, "store_not_found");
    const { id: visitorId, isNew } = await resolveVisitor();
    const conversation = await getOrCreateConversation(store.id, "web", visitorId);
    await resetConversation(conversation.id);
    const response = NextResponse.json({ ok: true });
    if (isNew) attachVisitorCookie(response, visitorId);
    return response;
  } catch (err) {
    return errorResponse(err);
  }
}
