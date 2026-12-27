import { getAuth, unauthorized } from "@/lib/auth";
import { sendManualCustomerMessage } from "@/lib/customer-notify";
import { checkRateLimit, getCustomerById } from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";

export const maxDuration = 30;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const limit = await checkRateLimit(`cust_msg:${auth.store.id}`, 60, 60);
    if (!limit.allowed) {
      throw new SarvamError("Too many messages. Please wait a minute.", 429, "rate_limited");
    }
    const { id } = await params;
    const body = (await request.json()) as { text?: string };
    const customer = await getCustomerById(auth.store.id, id);
    if (!customer) throw new SarvamError("Customer not found.", 404, "customer_not_found");
    const result = await sendManualCustomerMessage(auth.store, customer, body.text || "");
    return Response.json({ ok: true, messageId: result.messageId });
  } catch (err) {
    return errorResponse(err);
  }
}
