import { composeKhataReminder } from "@/lib/assistant";
import { getAuth, unauthorized } from "@/lib/auth";
import { errorResponse, SarvamError } from "@/lib/sarvam";
import type { LangCode } from "@/lib/types";

export const maxDuration = 60;

interface ReminderBody {
  customer?: string;
  amount?: number;
  balance?: number;
  lang?: LangCode;
}

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json()) as ReminderBody;
    const customer = (body.customer ?? "").trim();
    const amount = Number(body.amount) || 0;
    if (!customer) throw new SarvamError("Missing customer.", 400, "missing_customer");
    if (amount <= 0) throw new SarvamError("Missing amount.", 400, "missing_amount");

    const lang = body.lang ?? auth.store.ownerLang ?? "hi-IN";
    const message = await composeKhataReminder({
      customer,
      amount,
      balance: typeof body.balance === "number" ? body.balance : undefined,
      lang,
      storeName: auth.store.name || "Kirana Store",
    });
    return Response.json({ message, lang });
  } catch (err) {
    return errorResponse(err);
  }
}
