import { askStore, sanitizeStoreState } from "@/lib/assistant";
import { getAuth, unauthorized } from "@/lib/auth";
import { getStoreSnapshot } from "@/lib/repo";
import { errorResponse, SarvamError } from "@/lib/sarvam";

export const maxDuration = 60;

interface AskStoreBody {
  question?: string;
  detectedLang?: string | null;
}

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json()) as AskStoreBody;
    const question = (body.question ?? "").trim();
    if (!question) throw new SarvamError("Missing question.", 400, "missing_question");

    const snapshot = await getStoreSnapshot(auth.store);
    const state = sanitizeStoreState({
      version: 1,
      store: { name: snapshot.store.name, ownerLang: snapshot.store.ownerLang },
      products: snapshot.products,
      orders: snapshot.orders,
      khata: snapshot.khata,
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
