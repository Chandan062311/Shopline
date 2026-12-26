import { askStore, sanitizeStoreState, type SanitizedStoreState } from "@/lib/assistant";
import { errorResponse, SarvamError } from "@/lib/sarvam";

export const maxDuration = 60;

interface AskStoreBody {
  question?: string;
  detectedLang?: string | null;
  state?: SanitizedStoreState;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as AskStoreBody;
    const question = (body.question ?? "").trim();
    if (!question) throw new SarvamError("Missing question.", 400, "missing_question");
    if (!body.state) throw new SarvamError("Missing store state.", 400, "missing_state");

    const state = sanitizeStoreState({
      version: 1,
      store: body.state.store,
      products: body.state.products ?? [],
      orders: body.state.orders ?? [],
      khata: body.state.khata ?? [],
      chat: { customerName: "Customer", customerLang: "hi-IN", messages: [], draft: null },
      seq: { order: 0, khata: 0, msg: 0 },
    });

    const result = await askStore({
      question: question.slice(0, 1000),
      detectedLang: body.detectedLang,
      state,
    });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
