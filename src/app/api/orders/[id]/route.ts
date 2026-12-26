import { getAuth, unauthorized } from "@/lib/auth";
import { updateOrderStatus } from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";
import type { OrderStatus } from "@/lib/types";

const VALID: OrderStatus[] = [
  "confirmed",
  "packing",
  "out_for_delivery",
  "delivered",
  "cancelled",
];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const { id } = await params;
    const body = (await request.json()) as { status?: string };
    if (!body.status || !VALID.includes(body.status as OrderStatus)) {
      throw new SarvamError("Invalid order status.", 400, "invalid_status");
    }
    const order = await updateOrderStatus(auth.store.id, id, body.status as OrderStatus);
    if (!order) throw new SarvamError("Order not found.", 404, "order_not_found");
    return Response.json({ ok: true, order });
  } catch (err) {
    return errorResponse(err);
  }
}
