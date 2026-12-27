"use client";

import { useState } from "react";
import { clientUpdateOrderStatus } from "@/lib/client";
import { formatMoney, qtyLabel } from "@/lib/catalog";
import { getLang } from "@/lib/language";
import { useStoreData } from "@/lib/store-context";
import type { Order, OrderStatus } from "@/lib/types";
import { Icon } from "./icons";

const STATUS_STYLE: Record<OrderStatus, string> = {
  confirmed: "border-mustard bg-[#FDF1CC] text-ink",
  packing: "border-saffron/60 bg-[#FCE7D5] text-clay",
  out_for_delivery: "border-forest/30 bg-[#DFF1E7] text-forest",
  delivered: "border-ink/15 bg-[#EFEBDE] text-ink/55",
  cancelled: "border-clay/30 bg-[#FBEADF] text-clay",
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  confirmed: "New order",
  packing: "Packing",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const NEXT_ACTION: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
  confirmed: { next: "packing", label: "Start packing" },
  packing: { next: "out_for_delivery", label: "Send for delivery" },
  out_for_delivery: { next: "delivered", label: "Mark delivered" },
};

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function clockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export function OrdersPanel() {
  const { data: state, refresh } = useStoreData();
  const [notice, setNotice] = useState<string | null>(null);
  if (!state) return null;

  const orders = [...state.orders].sort((a, b) => b.createdAt - a.createdAt);

  async function advance(order: Order) {
    const action = NEXT_ACTION[order.status];
    if (!action) return;
    try {
      const res = await clientUpdateOrderStatus(order.id, action.next);
      await refresh();
      if (res.notified) {
        setNotice(`${order.code} update sent to ${order.customerName} on WhatsApp.`);
        setTimeout(() => setNotice(null), 3800);
      }
    } catch {
      // Keep current status if the update failed; provider refresh will resync.
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-extrabold tracking-tight text-ink">Order book</h2>
          <p className="text-[12px] text-ink/50">
            Every voice note lands here — already structured, priced and stock-checked.
          </p>
        </div>
        <span className="rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[11px] font-bold text-ink/55">
          {orders.length} orders
        </span>
      </div>

      {notice && (
        <p className="flex items-center gap-1.5 rounded-xl border border-forest/25 bg-[#EEF5EF] px-3 py-2 text-[12px] font-semibold text-forest">
          <Icon name="check" size={13} /> {notice}
        </p>
      )}

      {orders.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-ink/15 bg-white/60 p-8 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-cream text-ink/40">
            <Icon name="receipt" size={22} />
          </div>
          <p className="mt-3 text-[14px] font-bold text-ink">No orders yet</p>
          <p className="mt-1 text-[12px] text-ink/50">
            Send a voice note in the customer chat to see an order appear here.
          </p>
        </div>
      )}

      {orders.map((order) => {
        const action = NEXT_ACTION[order.status];
        const lang = getLang(order.customerLang);
        const isNew = order.status === "confirmed";
        const phoneDigits = (order.customerPhone || "").replace(/[^\d]/g, "");
        return (
          <article
            key={order.id}
            className={[
              "order-card rounded-2xl border-2 bg-white p-4 transition-colors",
              isNew ? "border-ink shadow-[4px_4px_0_0_var(--ink)]" : "border-ink/10 hover:border-ink/25",
            ].join(" ")}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg border-2 border-ink bg-cream px-2 py-0.5 text-[12px] font-extrabold text-ink">
                  {order.code}
                </span>
                <div>
                  <div className="text-[14px] font-bold leading-tight text-ink">
                    {order.customerName}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink/45">
                    <Icon name="clock" size={11} />
                    {clockTime(order.createdAt)} · {timeAgo(order.createdAt)} · {lang.label}
                    {order.channel === "whatsapp" && (
                      <span className="rounded-full border border-forest/25 bg-[#DFF1E7] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-forest">
                        WhatsApp
                      </span>
                    )}
                    {order.channel === "call" && (
                      <span className="rounded-full border border-ink/20 bg-[#E7E9FA] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-ink/70">
                        Phone call
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {phoneDigits.length >= 8 && (
                  <>
                    <a
                      href={`tel:+${phoneDigits}`}
                      className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-white px-2.5 py-1 text-[11px] font-extrabold text-ink hover:bg-cream"
                    >
                      Call
                    </a>
                    <a
                      href={`https://wa.me/${phoneDigits}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border-2 border-forest/30 bg-[#DFF1E7] px-2.5 py-1 text-[11px] font-extrabold text-forest hover:bg-[#cde8d9]"
                    >
                      WhatsApp
                    </a>
                  </>
                )}
                <span
                  className={[
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold",
                    STATUS_STYLE[order.status],
                  ].join(" ")}
                >
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                  {STATUS_LABEL[order.status]}
                </span>
              </div>
            </div>

            <ul className="mt-3 divide-y divide-dashed divide-ink/10 rounded-xl border border-ink/10 bg-cream/60 px-3">
              {order.items.map((item) => (
                <li
                  key={item.productId}
                  className="flex items-center justify-between gap-3 py-1.5 text-[13px]"
                >
                  <span className="min-w-0 truncate font-medium text-ink">
                    {item.name}
                    <span className="ml-1.5 text-[11.5px] font-semibold text-ink/45">
                      × {qtyLabel(item.qty, item.unit)}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold text-ink">{formatMoney(item.total)}</span>
                </li>
              ))}
            </ul>

            {(order.customerText || order.shopNote) && (
              <div className="mt-2.5 rounded-xl border border-ink/10 bg-[#F6F1E4] px-3 py-2 text-[11.5px] leading-relaxed">
                {order.customerText && (
                  <p className="text-ink/65">
                    <span className="font-bold uppercase tracking-wide text-ink/40">
                      {lang.label} note
                    </span>{" "}
                    “{order.customerText}”
                  </p>
                )}
                {order.shopNote && (
                  <p className="mt-0.5 text-ink/65">
                    <span className="font-bold uppercase tracking-wide text-ink/40">
                      Shop note via Translate
                    </span>{" "}
                    “{order.shopNote}”
                  </p>
                )}
              </div>
            )}

            {order.notes && (
              <p className="mt-2 text-[12px] font-medium text-clay">Note: {order.notes}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-ink/40">
                  Total
                </span>
                <span className="text-[18px] font-extrabold tracking-tight text-ink">
                  {formatMoney(order.total)}
                </span>
                {order.prism?.available && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-ink/10 bg-cream px-2 py-0.5 text-[10px] font-semibold text-ink/45">
                    <Icon name="prism" size={10} />
                    Prism {order.prism.intent ?? "—"}
                    {typeof order.prism.isConfirmation === "number"
                      ? ` · ${order.prism.isConfirmation.toFixed(2)}`
                      : ""}
                  </span>
                )}
              </div>

              {action ? (
                <button
                  type="button"
                  onClick={() => advance(order)}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-3.5 py-1.5 text-[12px] font-bold text-paper transition-all hover:bg-forest active:translate-x-[1px] active:translate-y-[1px]"
                >
                  {action.label}
                  <Icon name="arrow" size={13} />
                </button>
              ) : order.status === "delivered" ? (
                <span className="inline-flex items-center gap-1 text-[12px] font-bold text-forest">
                  <Icon name="check" size={14} /> Delivered
                </span>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
