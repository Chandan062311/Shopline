"use client";

import { useEffect, useState } from "react";
import { formatMoney } from "@/lib/catalog";
import type { Product } from "@/lib/types";
import { Icon } from "./icons";

export function QRLabels({
  products,
  storeName,
  onClose,
}: {
  products: Product[];
  storeName: string;
  onClose: () => void;
}) {
  const [images, setImages] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const QRCode = (await import("qrcode")).default;
        const entries = await Promise.all(
          products.map(async (p) => {
            const url = await QRCode.toDataURL(`slp:${p.id}`, {
              width: 280,
              margin: 1,
              errorCorrectionLevel: "M",
            });
            return [p.id, url] as const;
          })
        );
        if (cancelled) return;
        setImages(Object.fromEntries(entries));
      } catch (err) {
        console.error("[qr] generation failed", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [products]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/60 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Print product QR labels"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-[760px] flex-col overflow-hidden rounded-[24px] border-2 border-ink bg-white shadow-[5px_5px_0_0_var(--ink)]">
        <div className="flex items-center justify-between gap-2 border-b border-ink/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink">
              <Icon name="doc" size={16} />
            </span>
            <div>
              <h3 className="text-[15px] font-extrabold text-ink">Product QR labels</h3>
              <p className="text-[11px] text-ink/50">
                Print and stick on packs/shelves — scan to update stock in seconds.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-3 py-1.5 text-[11.5px] font-extrabold text-paper"
            >
              <Icon name="doc" size={12} /> Print labels
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR labels"
              className="grid h-8 w-8 place-items-center rounded-full border border-ink/20 text-ink/60 hover:border-ink hover:text-ink"
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        </div>

        <div className="qr-print-area overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {products.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border-2 border-dashed border-ink/30 bg-white p-2.5 text-center"
              >
                <div className="text-[9px] font-bold uppercase tracking-wide text-ink/40">
                  {storeName.slice(0, 28)}
                </div>
                {images[p.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={images[p.id]}
                    alt={`QR for ${p.name}`}
                    className="mx-auto mt-1 h-[112px] w-[112px]"
                  />
                ) : (
                  <div className="mx-auto mt-1 grid h-[112px] w-[112px] place-items-center rounded-lg bg-cream text-[10px] text-ink/40">
                    Generating…
                  </div>
                )}
                <div className="mt-1 line-clamp-2 text-[11px] font-extrabold leading-tight text-ink">
                  {p.name}
                </div>
                <div className="text-[10px] font-semibold text-ink/50">
                  {formatMoney(p.price)} / {p.unit}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
