"use client";

import { useMemo, useState } from "react";
import { clientRestockDraft } from "@/lib/client";
import { formatMoney, qtyLabel } from "@/lib/catalog";
import { LANGS, getLang } from "@/lib/language";
import { getStoreState, useStore } from "@/lib/store-client";
import type { LangCode, RestockDraftResult } from "@/lib/types";
import { Icon } from "./icons";

function daysToExpiry(expiry?: string): number | null {
  if (!expiry) return null;
  const diff = new Date(expiry).getTime() - Date.now();
  if (!Number.isFinite(diff)) return null;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

function suggestedQty(stock: number, lowStockAt: number) {
  const target = Math.max(lowStockAt * 2, 6);
  return Math.max(1, Math.ceil(target - stock));
}

export function RestockPanel() {
  const { state } = useStore();
  const [supplierName, setSupplierName] = useState("Suryakiran Traders");
  const [supplierLang, setSupplierLang] = useState<LangCode>("en-IN");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RestockDraftResult | null>(null);
  const [copied, setCopied] = useState<null | "owner" | "supplier">(null);

  const lowStock = useMemo(
    () => (state ? state.products.filter((p) => p.stock <= p.lowStockAt) : []),
    [state]
  );
  const expiring = useMemo(
    () =>
      state
        ? state.products
            .filter((p) => {
              const d = daysToExpiry(p.expiry);
              return d != null && d <= 4;
            })
            .sort((a, b) => (a.expiry ?? "").localeCompare(b.expiry ?? ""))
        : [],
    [state]
  );

  if (!state) return null;

  async function draft() {
    if (lowStock.length === 0) return;
    setBusy(true);
    setError(null);
    setCopied(null);
    try {
      const fresh = getStoreState();
      const res = await clientRestockDraft({
        items: lowStock.map((p) => ({
          name: p.name,
          unit: p.unit,
          stock: p.stock,
          lowStockAt: p.lowStockAt,
        })),
        supplierName: supplierName.trim() || undefined,
        supplierLang,
        ownerLang: fresh.store.ownerLang,
        storeName: fresh.store.name,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not draft the supplier order.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, which: "owner" | "supplier") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied((c) => (c === which ? null : c)), 1800);
    } catch {
      setError("Clipboard is blocked in this browser. Select the text and copy manually.");
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-[17px] font-extrabold tracking-tight text-ink">Restock &amp; expiry</h2>
        <p className="text-[12px] text-ink/50">
          Low stock yahan se seedha supplier order draft ban jaata hai — your language or theirs.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border-2 border-ink/10 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-ink/45">
              Low stock
            </span>
            <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-[#FCE7D5] text-clay">
              <Icon name="truck" size={16} />
            </span>
          </div>
          <div className="mt-1 text-[24px] font-extrabold leading-tight text-ink">
            {lowStock.length}{" "}
            <span className="text-[13px] font-semibold text-ink/45">item{lowStock.length === 1 ? "" : "s"}</span>
          </div>
        </div>
        <div className="rounded-2xl border-2 border-ink/10 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-ink/45">
              Expiring in 4 days
            </span>
            <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-[#FDF1CC] text-ink">
              <Icon name="clock" size={16} />
            </span>
          </div>
          <div className="mt-1 text-[24px] font-extrabold leading-tight text-ink">
            {expiring.length}{" "}
            <span className="text-[13px] font-semibold text-ink/45">item{expiring.length === 1 ? "" : "s"}</span>
          </div>
        </div>
      </div>

      <section className="rounded-2xl border-2 border-ink bg-white p-4 shadow-[4px_4px_0_0_var(--ink)]">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink">
            <Icon name="truck" size={16} />
          </span>
          <h3 className="text-[14px] font-extrabold text-ink">Supplier order draft</h3>
        </div>

        {lowStock.length === 0 ? (
          <p className="mt-3 text-[12.5px] text-ink/55">
            Sab items stock mein hain. Jab stock lowStockAt se neeche jaayega, woh yahan aa jaayenge.
          </p>
        ) : (
          <>
            <ul className="mt-3 divide-y divide-dashed divide-ink/10 rounded-xl border border-ink/10 bg-cream/60 px-3">
              {lowStock.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12.5px]"
                >
                  <span className="min-w-0 font-semibold text-ink">
                    {p.name}
                    <span className="ml-1.5 text-[11px] font-medium text-ink/45">
                      · stock {qtyLabel(p.stock, p.unit)} · reorder at {p.lowStockAt}
                    </span>
                  </span>
                  <span className="rounded-full border border-ink/15 bg-white px-2 py-0.5 text-[11px] font-extrabold text-ink">
                    order {suggestedQty(p.stock, p.lowStockAt)} {p.unit}
                  </span>
                </li>
              ))}
            </ul>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                draft();
              }}
              className="mt-3 flex flex-wrap items-end gap-2"
            >
              <label className="min-w-[170px] flex-1">
                <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                  Supplier name
                </span>
                <input
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="e.g. Suryakiran Traders"
                  className="h-10 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
                />
              </label>
              <label>
                <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                  Supplier language
                </span>
                <select
                  value={supplierLang}
                  onChange={(e) => setSupplierLang(e.target.value as LangCode)}
                  className="h-10 rounded-xl border-2 border-ink/15 bg-cream px-3 text-[12.5px] font-semibold text-ink outline-none focus:border-ink"
                >
                  {LANGS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.native} · {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 text-[12.5px] font-extrabold text-paper transition-all hover:bg-forest disabled:opacity-45"
              >
                {busy ? "Drafting…" : "Draft order"}
                <Icon name="arrow" size={14} />
              </button>
            </form>

            {supplierLang !== state.store.ownerLang && (
              <p className="mt-1.5 text-[11px] text-ink/45">
                Supplier speaks {getLang(supplierLang).label} — Mayura / Sarvam Translate will
                translate the drafted order.
              </p>
            )}

            {error && (
              <div className="mt-2 rounded-xl border border-clay/30 bg-[#FBEADF] px-3 py-2 text-[12px] text-clay">
                {error}
              </div>
            )}

            {result && (
              <div className="mt-3 space-y-2">
                <div className="rounded-xl border border-ink/10 bg-cream/60 p-3">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                      Draft · {getLang(state.store.ownerLang).label} · Sarvam 105B
                    </span>
                    <button
                      type="button"
                      onClick={() => copy(result.message, "owner")}
                      className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[11px] font-bold text-ink/65 hover:border-ink/40 hover:text-ink"
                    >
                      <Icon name="copy" size={12} /> {copied === "owner" ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed text-ink">
                    {result.message}
                  </pre>
                </div>

                {result.translated && (
                  <div className="rounded-xl border border-forest/25 bg-[#EEF5EF] p-3">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-forest/70">
                        Translated · {getLang(result.supplierLang).label} · Mayura / Sarvam Translate
                      </span>
                      <button
                        type="button"
                        onClick={() => copy(result.translated ?? "", "supplier")}
                        className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[11px] font-bold text-ink/65 hover:border-ink/40 hover:text-ink"
                      >
                        <Icon name="copy" size={12} /> {copied === "supplier" ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed text-ink">
                      {result.translated}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-[#FDF1CC] text-ink">
            <Icon name="clock" size={16} />
          </span>
          <div>
            <h3 className="text-[14px] font-extrabold text-ink">Expiring soon</h3>
            <p className="text-[11.5px] text-ink/50">
              Move these to the front shelf or bundle them before they go to waste.
            </p>
          </div>
        </div>
        {expiring.length === 0 ? (
          <p className="mt-3 text-[12.5px] text-ink/50">Koi item 4 din mein expire nahi ho raha.</p>
        ) : (
          <ul className="mt-3 divide-y divide-dashed divide-ink/10 rounded-xl border border-ink/10 bg-cream/60 px-3">
            {expiring.map((p) => {
              const d = daysToExpiry(p.expiry);
              return (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-[12.5px]">
                  <span className="min-w-0">
                    <span className="font-semibold text-ink">{p.name}</span>
                    <span className="ml-1.5 text-[11px] text-ink/45">
                      · {qtyLabel(p.stock, p.unit)} · {formatMoney(p.price)} each
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-[#FDF1CC] px-2 py-0.5 text-[10.5px] font-extrabold text-ink">
                    {p.expiry} ·{" "}
                    {d != null && d >= 0 ? `${d} day${d === 1 ? "" : "s"} left` : "expired"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
