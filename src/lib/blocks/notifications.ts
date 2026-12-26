import { formatMoney } from "../catalog";
import type { Order } from "../types";

/**
 * Notification blocks format outbound messages. Delivery adapters (WhatsApp, future
 * SMS/email) call these formatters so the copy stays consistent across channels.
 */
export function formatOrderAlertBlock(order: Order, emoji = "🔔"): string {
  const lines = order.items
    .map((i) => `• ${i.name} ×${i.qty} — ${formatMoney(i.total)}`)
    .join("\n");
  const channelLabel =
    order.channel === "call"
      ? "Phone call"
      : order.channel === "whatsapp"
      ? "WhatsApp"
      : order.channel === "web"
      ? "Web"
      : "Order";
  return `${emoji} New ${channelLabel} order ${order.code}\n${order.customerName} · ${formatMoney(
    order.total
  )}\n${lines}${order.shopNote ? `\n\nShop note: ${order.shopNote}` : ""}`;
}
