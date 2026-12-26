import { getAuth, unauthorized } from "@/lib/auth";
import { insertKhataEntry } from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json()) as {
      customer?: string;
      amount?: number;
      kind?: string;
      note?: string;
    };
    const customer = (body.customer ?? "").trim().slice(0, 80);
    const amount = Number(body.amount);
    const kind = body.kind === "payment" ? "payment" : "credit";
    if (!customer) throw new SarvamError("Customer name is required.", 400, "missing_customer");
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new SarvamError("Amount must be greater than 0.", 400, "invalid_amount");
    }
    const entry = await insertKhataEntry(auth.store.id, {
      customer,
      amount,
      kind,
      note: (body.note ?? "").trim().slice(0, 200) || undefined,
    });
    return Response.json({ ok: true, entry });
  } catch (err) {
    return errorResponse(err);
  }
}
