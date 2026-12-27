"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  clientGetCustomerDetail,
  clientGetCustomers,
  clientSendCustomerMessage,
  clientUpdateCustomer,
} from "@/lib/client";
import { formatMoney } from "@/lib/catalog";
import { useStoreData } from "@/lib/store-context";
import type { Customer, CustomerDetail, OrderStatus } from "@/lib/types";
import { Icon } from "./icons";

const STATUS_LABEL: Record<OrderStatus, string> = {
  confirmed: "New",
  packing: "Packing",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

function displayName(customer: Customer): string {
  const name = customer.name.trim();
  if (name && name.toLowerCase() !== "customer") return name;
  return customer.whatsappName?.trim() || "New contact";
}

function initials(customer: Customer): string {
  const label = displayName(customer);
  const letters = label
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
  return letters || customer.phone.slice(-2);
}

function formatDate(ts?: number): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function relTime(ts?: number): string {
  if (!ts) return "—";
  const diff = Date.now() - ts;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return formatDate(ts);
}

export function CustomersPanel({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const { data: state } = useStoreData();
  const [search, setSearch] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [listReload, setListReload] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailReload, setDetailReload] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const [nameDraft, setNameDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [tagsDraft, setTagsDraft] = useState("");
  const [optIn, setOptIn] = useState(true);
  const [saving, setSaving] = useState(false);

  const [messageText, setMessageText] = useState("");
  const [messageBusy, setMessageBusy] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const res = await clientGetCustomers(search);
          if (cancelled) return;
          setCustomers(res.customers);
          setListError(null);
          setSelectedId((prev) => prev ?? res.customers[0]?.id ?? null);
        } catch (err) {
          if (cancelled) return;
          setListError(err instanceof Error ? err.message : "Could not load customers.");
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
    }, search ? 220 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, listReload]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        setDetailLoading(true);
        try {
          const res = await clientGetCustomerDetail(selectedId);
          if (cancelled) return;
          setDetail(res.detail);
          setDetailError(null);
          setNameDraft(res.detail.customer.name || "");
          setNotesDraft(res.detail.customer.notes || "");
          setTagsDraft(res.detail.customer.tags.join(", "));
          setOptIn(res.detail.customer.marketingOptIn);
        } catch (err) {
          if (cancelled) return;
          setDetailError(err instanceof Error ? err.message : "Could not load customer.");
        } finally {
          if (!cancelled) setDetailLoading(false);
        }
      })();
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedId, detailReload]);

  useEffect(() => {
    const onRefresh = () => {
      setListReload((k) => k + 1);
      setDetailReload((k) => k + 1);
    };
    window.addEventListener("shopline:refresh", onRefresh);
    return () => window.removeEventListener("shopline:refresh", onRefresh);
  }, []);

  function reloadAll() {
    setListReload((k) => k + 1);
    setDetailReload((k) => k + 1);
  }

  function selectCustomer(id: string) {
    setSelectedId(id);
    setNotice(null);
    setDetailError(null);
    setMessageError(null);
    setMessageText("");
  }

  async function saveCustomer(e: FormEvent) {
    e.preventDefault();
    if (!selectedId || saving) return;
    setSaving(true);
    setNotice(null);
    setDetailError(null);
    try {
      await clientUpdateCustomer(selectedId, {
        name: nameDraft.trim(),
        notes: notesDraft.trim() || null,
        tags: tagsDraft
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        marketingOptIn: optIn,
      });
      setNotice("Customer profile saved.");
      reloadAll();
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not save customer.");
    } finally {
      setSaving(false);
    }
  }

  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    if (!selectedId || messageBusy || !messageText.trim()) return;
    setMessageBusy(true);
    setMessageError(null);
    setNotice(null);
    try {
      await clientSendCustomerMessage(selectedId, messageText.trim());
      setMessageText("");
      setNotice("Message sent on WhatsApp.");
      reloadAll();
    } catch (err) {
      setMessageError(err instanceof Error ? err.message : "Could not send the message.");
    } finally {
      setMessageBusy(false);
    }
  }

  const totalOutstanding = customers.reduce((sum, c) => sum + Math.max(0, c.pendingKhata), 0);
  const repeatCount = customers.filter((c) => c.ordersCount >= 2).length;
  const newCount = customers.filter((c) => c.ordersCount === 0).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-extrabold tracking-tight text-ink">Customers</h2>
          <p className="text-[12px] text-ink/50">
            WhatsApp contacts, order history, udhaar and notes — saved automatically from your
            Shopline line.
          </p>
        </div>
        <span className="rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[11px] font-bold text-ink/55">
          {customers.length} contacts
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border-2 border-ink/10 bg-white p-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-ink/45">Repeat buyers</div>
          <div className="mt-0.5 text-[19px] font-extrabold text-ink">{repeatCount}</div>
        </div>
        <div className="rounded-2xl border-2 border-ink/10 bg-white p-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-ink/45">New contacts</div>
          <div className="mt-0.5 text-[19px] font-extrabold text-ink">{newCount}</div>
        </div>
        <div className="rounded-2xl border-2 border-ink/10 bg-white p-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-ink/45">Udhaar out</div>
          <div className="mt-0.5 text-[19px] font-extrabold text-clay">{formatMoney(totalOutstanding)}</div>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <section className="rounded-2xl border-2 border-ink/10 bg-white p-3.5">
          <label className="block">
            <span className="sr-only">Search customers</span>
            <div className="flex items-center gap-2 rounded-full border-2 border-ink/15 bg-cream px-3.5">
              <Icon name="users" size={14} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, tag or note…"
                className="h-10 min-w-0 flex-1 bg-transparent text-[12.5px] font-medium text-ink outline-none placeholder:text-ink/35"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="text-[12px] font-bold text-ink/40 hover:text-ink"
                >
                  ×
                </button>
              )}
            </div>
          </label>

          {listError && (
            <p className="mt-2 rounded-xl border border-clay/30 bg-[#FBEADF] px-3 py-2 text-[12px] font-semibold text-clay">
              {listError}
            </p>
          )}

          {loading && customers.length === 0 ? (
            <p className="mt-4 text-center text-[12px] font-semibold text-ink/45">Loading customers…</p>
          ) : customers.length === 0 ? (
            <div className="mt-3 rounded-2xl border-2 border-dashed border-ink/15 bg-cream/50 p-5 text-center">
              <p className="text-[13px] font-extrabold text-ink">No customers yet</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-ink/50">
                When someone messages your Shopline WhatsApp line or places an order, their
                contact, order history and udhaar appear here automatically.
              </p>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="mt-3 inline-flex items-center gap-1 rounded-full border-2 border-ink bg-ink px-3 py-1.5 text-[11.5px] font-extrabold text-paper"
                >
                  Share your WhatsApp line <Icon name="arrow" size={12} />
                </button>
              )}
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {customers.map((c) => {
                const active = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectCustomer(c.id)}
                    className={[
                      "flex w-full items-start gap-2.5 rounded-xl border-2 p-2.5 text-left transition-colors",
                      active
                        ? "border-ink bg-cream shadow-[2px_2px_0_0_var(--ink)]"
                        : "border-ink/10 bg-white hover:border-ink/30",
                    ].join(" ")}
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-[#DFF1E7] text-[11px] font-extrabold text-ink">
                      {initials(c)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-extrabold text-ink">
                          {displayName(c)}
                        </span>
                        <span className="shrink-0 text-[10px] font-semibold text-ink/40">
                          {relTime(c.lastContactAt)}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[11px] font-semibold text-ink/50">
                        +{c.phone}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {c.ordersCount >= 2 && (
                          <span className="rounded-full border border-forest/25 bg-[#EEF5EF] px-1.5 py-0.5 text-[9.5px] font-extrabold text-forest">
                            Repeat
                          </span>
                        )}
                        {c.ordersCount === 0 && (
                          <span className="rounded-full border border-ink/15 bg-cream px-1.5 py-0.5 text-[9.5px] font-extrabold text-ink/55">
                            New
                          </span>
                        )}
                        {c.pendingKhata > 0.5 && (
                          <span className="rounded-full border border-clay/30 bg-[#FBEADF] px-1.5 py-0.5 text-[9.5px] font-extrabold text-clay">
                            Udhaar {formatMoney(c.pendingKhata)}
                          </span>
                        )}
                        {c.tags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-ink/15 bg-white px-1.5 py-0.5 text-[9.5px] font-bold text-ink/55"
                          >
                            {tag}
                          </span>
                        ))}
                      </span>
                      <span className="mt-1 block text-[10.5px] font-semibold text-ink/45">
                        {c.ordersCount} order{c.ordersCount === 1 ? "" : "s"} ·{" "}
                        {formatMoney(c.totalSpent)}
                        {c.lastOrderAt ? ` · last ${formatDate(c.lastOrderAt)}` : ""}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border-2 border-ink/10 bg-white p-3.5">
          {!selectedId ? (
            <p className="py-10 text-center text-[12px] font-semibold text-ink/45">
              Select a customer to see their details.
            </p>
          ) : detailLoading && !detail ? (
            <p className="py-10 text-center text-[12px] font-semibold text-ink/45">
              Loading customer…
            </p>
          ) : detail ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-ink bg-mustard text-[13px] font-extrabold text-ink">
                    {initials(detail.customer)}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-extrabold text-ink">
                      {displayName(detail.customer)}
                    </h3>
                    <p className="text-[11.5px] font-semibold text-ink/50">
                      +{detail.customer.phone}
                      {detail.customer.lang ? ` · ${detail.customer.lang}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <a
                    href={`tel:+${detail.customer.phone}`}
                    className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-white px-3 py-1 text-[11px] font-extrabold text-ink hover:bg-cream"
                  >
                    <Icon name="phone" size={12} /> Call
                  </a>
                  <a
                    href={`https://wa.me/${detail.customer.phone}?text=${encodeURIComponent(
                      `Hi ${displayName(detail.customer)}, this is ${state?.store.name || "your shop"}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-ink px-3 py-1 text-[11px] font-extrabold text-paper hover:bg-forest"
                  >
                    WhatsApp chat <Icon name="arrow" size={11} />
                  </a>
                </div>
              </div>

              {detailError && (
                <p className="rounded-xl border border-clay/30 bg-[#FBEADF] px-3 py-2 text-[12px] font-semibold text-clay">
                  {detailError}
                </p>
              )}
              {notice && (
                <p className="flex items-center gap-1.5 rounded-xl border border-forest/25 bg-[#EEF5EF] px-3 py-2 text-[12px] font-semibold text-forest">
                  <Icon name="check" size={13} /> {notice}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-ink/10 bg-cream/60 p-2">
                  <div className="text-[9.5px] font-bold uppercase tracking-wide text-ink/45">Orders</div>
                  <div className="text-[16px] font-extrabold text-ink">{detail.customer.ordersCount}</div>
                </div>
                <div className="rounded-xl border border-ink/10 bg-cream/60 p-2">
                  <div className="text-[9.5px] font-bold uppercase tracking-wide text-ink/45">Spent</div>
                  <div className="text-[16px] font-extrabold text-ink">
                    {formatMoney(detail.customer.totalSpent)}
                  </div>
                </div>
                <div className="rounded-xl border border-ink/10 bg-cream/60 p-2">
                  <div className="text-[9.5px] font-bold uppercase tracking-wide text-ink/45">Udhaar</div>
                  <div className="text-[16px] font-extrabold text-clay">
                    {formatMoney(Math.max(0, detail.customer.pendingKhata))}
                  </div>
                </div>
                <div className="rounded-xl border border-ink/10 bg-cream/60 p-2">
                  <div className="text-[9.5px] font-bold uppercase tracking-wide text-ink/45">Last order</div>
                  <div className="text-[14px] font-extrabold text-ink">
                    {formatDate(detail.customer.lastOrderAt)}
                  </div>
                </div>
              </div>

              <form onSubmit={sendMessage} className="rounded-xl border-2 border-ink/10 bg-cream/50 p-2.5">
                <label className="block">
                  <span className="mb-1 block text-[10.5px] font-extrabold uppercase tracking-wide text-ink/45">
                    Message on WhatsApp · from your Shopline line
                  </span>
                  <textarea
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    rows={2}
                    maxLength={1500}
                    placeholder={`Write to ${displayName(detail.customer)}…`}
                    className="w-full resize-none rounded-xl border-2 border-ink/15 bg-white px-3 py-2 text-[12.5px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
                  />
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={messageBusy || !messageText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-3.5 py-1.5 text-[11.5px] font-extrabold text-ink disabled:opacity-45"
                  >
                    {messageBusy ? "Sending…" : "Send on WhatsApp"} <Icon name="send" size={12} />
                  </button>
                  <span className="text-[10.5px] text-ink/45">
                    Meta allows free-form replies inside the 24-hour window; outside it needs an
                    approved template.
                  </span>
                </div>
                {messageError && (
                  <p className="mt-1.5 text-[11.5px] font-semibold text-clay">{messageError}</p>
                )}
              </form>

              <form onSubmit={saveCustomer} className="rounded-xl border border-ink/10 bg-white p-2.5">
                <div className="mb-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-ink/45">
                  Relationship notes
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-bold text-ink/50">Name</span>
                    <input
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      placeholder="Customer name"
                      className="h-9 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[12.5px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-bold text-ink/50">
                      Tags (comma separated)
                    </span>
                    <input
                      value={tagsDraft}
                      onChange={(e) => setTagsDraft(e.target.value)}
                      placeholder="regular, evening, wholesale"
                      className="h-9 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[12.5px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
                    />
                  </label>
                </div>
                <label className="mt-2 block">
                  <span className="mb-1 block text-[10.5px] font-bold text-ink/50">
                    Notes for you
                  </span>
                  <textarea
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    rows={2}
                    maxLength={500}
                    placeholder="Prefers 500ml packs, pays by Friday, delivery after 6pm…"
                    className="w-full resize-none rounded-xl border-2 border-ink/15 bg-cream px-3 py-2 text-[12.5px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
                  />
                </label>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-[11.5px] font-semibold text-ink/60">
                    <input
                      type="checkbox"
                      checked={optIn}
                      onChange={(e) => setOptIn(e.target.checked)}
                      className="h-4 w-4 accent-[var(--forest)]"
                    />
                    Send promotional updates
                  </label>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-full border-2 border-ink bg-ink px-3.5 py-1.5 text-[11.5px] font-extrabold text-paper hover:bg-forest disabled:opacity-45"
                  >
                    {saving ? "Saving…" : "Save customer"}
                  </button>
                </div>
              </form>

              <div>
                <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-ink/45">
                  Order history
                </h4>
                {detail.orders.length === 0 ? (
                  <p className="mt-1.5 text-[12px] text-ink/45">No orders yet.</p>
                ) : (
                  <div className="mt-1.5 space-y-1.5">
                    {detail.orders.map((o) => (
                      <div
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/10 bg-cream/50 px-2.5 py-2 text-[11.5px]"
                      >
                        <div className="min-w-0">
                          <span className="font-extrabold text-ink">{o.code}</span>{" "}
                          <span className="text-ink/40">· {formatDate(o.createdAt)}</span>
                          <div className="truncate text-[10.5px] text-ink/50">
                            {o.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full border border-ink/15 bg-white px-2 py-0.5 text-[9.5px] font-bold text-ink/55">
                            {STATUS_LABEL[o.status]}
                          </span>
                          <span className="font-extrabold text-ink">{formatMoney(o.total)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detail.khata.length > 0 && (
                <div>
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-ink/45">
                    Khata entries
                  </h4>
                  <div className="mt-1.5 space-y-1">
                    {detail.khata.slice(0, 6).map((k) => (
                      <div
                        key={k.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-ink/10 bg-cream/40 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="text-ink/55">
                          {formatDate(k.createdAt)} · {k.kind === "credit" ? "Udhaar" : "Payment"}
                          {k.note ? ` · ${k.note}` : ""}
                        </span>
                        <span
                          className={[
                            "font-extrabold",
                            k.kind === "credit" ? "text-clay" : "text-forest",
                          ].join(" ")}
                        >
                          {k.kind === "credit" ? "+" : "−"}
                          {formatMoney(k.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-ink/45">
                  Recent WhatsApp conversation
                </h4>
                {detail.messages.length === 0 ? (
                  <p className="mt-1.5 text-[12px] text-ink/45">No chat messages yet.</p>
                ) : (
                  <div className="mt-1.5 max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-ink/10 bg-cream/40 p-2.5">
                    {detail.messages.slice(-12).map((m) => (
                      <div
                        key={m.id}
                        className={[
                          "w-fit max-w-[88%] rounded-2xl px-2.5 py-1.5 text-[11.5px] leading-relaxed",
                          m.role === "customer"
                            ? "ml-auto border border-forest/20 bg-[#DFF1E7] text-ink"
                            : "border border-ink/10 bg-white text-ink/75",
                        ].join(" ")}
                      >
                        {m.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="py-10 text-center text-[12px] font-semibold text-clay">
              {detailError || "Select a customer."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
