import { runOrderTurn } from "@/lib/order-brain";
import { errorResponse, SarvamError } from "@/lib/sarvam";
import type { ChatDraft, LangCode, Product } from "@/lib/types";

export const maxDuration = 60;

interface OrderTurnBody {
  message?: string;
  detectedLang?: string | null;
  customerLang?: LangCode;
  draft?: ChatDraft | null;
  catalog?: Product[];
  customerName?: string;
  history?: { from: "customer" | "shop"; text: string }[];
  lastShopMessage?: string;
  ownerLang?: LangCode;
  nextOrderCode?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as OrderTurnBody;
    const message = (body.message ?? "").trim();
    if (!message) throw new SarvamError("Missing message.", 400, "missing_message");
    if (!Array.isArray(body.catalog)) {
      throw new SarvamError("Missing catalog.", 400, "missing_catalog");
    }

    const result = await runOrderTurn({
      message: message.slice(0, 2000),
      detectedLang: body.detectedLang,
      customerLang: body.customerLang ?? "hi-IN",
      draft: body.draft ?? null,
      catalog: body.catalog.slice(0, 80),
      customerName: body.customerName,
      history: (body.history ?? []).slice(-8),
      lastShopMessage: body.lastShopMessage,
      ownerLang: body.ownerLang ?? "hi-IN",
      nextOrderCode: body.nextOrderCode,
    });

    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
