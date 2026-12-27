import { getAuth, unauthorized } from "@/lib/auth";
import { notifyCustomerOrderStatus } from "@/lib/customer-notify";
import { getOrderById, updateOrderStatus } from "@/lib/repo";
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
    const previous = await getOrderById(auth.store.id, id);
    if (!previous) throw new SarvamError("Order not found.", 404, "order_not_found");
    const order = await updateOrderStatus(auth.store.id, id, body.status as OrderStatus);
    if (!order) throw new SarvamError("Order not found.", 404, "order_not_found");
    let notified = false;
    if (previous.status !== order.status) {
      try {
        const result = await notifyCustomerOrderStatus(auth.store, order, order.status);
        notified = result.notified;
        if (!result.notified && result.error && result.error !== "missing_phone") {
          console.warn("[orders] customer status notification skipped:", result.error);
        }
      } catch (err) {
        console.warn("[orders] customer status notification failed", err);
      }
    }
    return Response.json({ ok: true, order, notified });
  } catch (err) {
    return errorResponse(err);
  }
}
