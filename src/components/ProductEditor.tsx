"use client";

import { useState } from "react";
import { clientCreateProduct, clientUpdateProduct } from "@/lib/client";
import type { Product, Unit } from "@/lib/types";
import { Icon } from "./icons";

const UNITS: Unit[] = ["kg", "g", "L", "ml", "pcs", "pack", "dozen"];

export function ProductEditor({
  product,
  initialBarcode,
  onClose,
  onSaved,
}: {
  product?: Product | null;
  initialBarcode?: string;
  onClose: () => void;
  onSaved: (product: Product, created: boolean) => void;
}) {
  const editing = Boolean(product);
  const [name, setName] = useState(product?.name ?? "");
  const [category, setCategory] = useState(product?.category ?? "General");
  const [unit, setUnit] = useState<Unit>(product?.unit ?? "pcs");
  const [price, setPrice] = useState(String(product?.price ?? ""));
  const [stock, setStock] = useState(String(product?.stock ?? "0"));
  const [lowStockAt, setLowStockAt] = useState(String(product?.lowStockAt ?? "2"));
  const [expiry, setExpiry] = useState(product?.expiry ?? "");
  const [barcode, setBarcode] = useState(product?.barcode ?? initialBarcode ?? "");
  const [aliases, setAliases] = useState(product?.aliases?.join(", ") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Please enter the product name.");
      return;
    }
    const priceNum = Math.max(0, Number(price) || 0);
    const stockNum = Math.max(0, Number(stock) || 0);
    const lowNum = Math.max(0, Number(lowStockAt) || 0);
    const aliasList = aliases
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean)
      .slice(0, 12);
    setBusy(true);
    setError(null);
    try {
      if (product) {
        const res = await clientUpdateProduct(product.id, {
          name: cleanName,
          aliases: aliasList.length ? aliasList : undefined,
          unit,
          price: priceNum,
          stock: stockNum,
          lowStockAt: lowNum,
          category: category.trim() || "General",
          expiry: expiry || null,
          barcode: barcode.trim() || null,
          reason: "product_edit",
          source: "console",
        });
        onSaved(res.product, false);
      } else {
        const res = await clientCreateProduct({
          name: cleanName,
          aliases: aliasList.length ? aliasList : undefined,
          unit,
          price: priceNum,
          stock: stockNum,
          lowStockAt: lowNum,
          category: category.trim() || "General",
          expiry: expiry || undefined,
          barcode: barcode.trim() || undefined,
        });
        onSaved(res.product, true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the product.");
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/60 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? "Edit product" : "Add product"}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-[520px] overflow-y-auto rounded-[24px] border-2 border-ink bg-white p-4 shadow-[5px_5px_0_0_var(--ink)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink">
              <Icon name="box" size={16} />
            </span>
            <div>
              <h3 className="text-[15px] font-extrabold text-ink">
                {editing ? "Edit product" : "Add product"}
              </h3>
              <p className="text-[11px] text-ink/50">
                {editing ? "Update price, stock, barcode or reorder level." : "Add an item to your real shop catalog."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product form"
            className="grid h-8 w-8 place-items-center rounded-full border border-ink/20 text-ink/60 hover:border-ink hover:text-ink"
          >
            <Icon name="x" size={14} />
          </button>
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
              Product name *
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Amul Taaza Doodh 500ml"
              required
              className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3.5 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                Category
              </span>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Dairy, Staples…"
                className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3.5 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                Unit
              </span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as Unit)}
                className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-semibold text-ink outline-none focus:border-ink"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                Price ₹
              </span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-semibold text-ink outline-none focus:border-ink"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                Stock now
              </span>
              <input
                type="number"
                min={0}
                step="0.001"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                placeholder="0"
                className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-semibold text-ink outline-none focus:border-ink"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                Low at
              </span>
              <input
                type="number"
                min={0}
                step="0.001"
                value={lowStockAt}
                onChange={(e) => setLowStockAt(e.target.value)}
                placeholder="2"
                className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-semibold text-ink outline-none focus:border-ink"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                Expiry (optional)
              </span>
              <input
                type="date"
                value={expiry}
                onChange={(e) => setExpiry(e.target.value)}
                className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[12.5px] font-medium text-ink outline-none focus:border-ink"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                Barcode / QR value (optional)
              </span>
              <input
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Scan barcode or leave blank"
                className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[12.5px] font-medium text-ink outline-none focus:border-ink"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
              Search aliases (comma separated, optional)
            </span>
            <input
              value={aliases}
              onChange={(e) => setAliases(e.target.value)}
              placeholder="doodh, milk, dudh"
              className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3.5 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
            />
          </label>

          {error && (
            <div className="rounded-xl border border-clay/30 bg-[#FBEADF] px-3 py-2 text-[12px] text-clay">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-ink/20 bg-white px-4 py-2 text-[12px] font-bold text-ink/60 hover:border-ink/40 hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 py-2 text-[12.5px] font-extrabold text-paper shadow-[2px_2px_0_0_var(--saffron)] disabled:opacity-45"
            >
              {busy ? "Saving…" : editing ? "Save changes" : "Add to catalog"}
              {!busy && <Icon name="check" size={14} />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
