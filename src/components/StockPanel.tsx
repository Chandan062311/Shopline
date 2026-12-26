"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  clientAdjustStock,
  clientDeleteProduct,
  clientDocAiExtract,
  clientDocAiStatus,
  clientImportProducts,
  clientProductSearch,
  clientStockMovements,
  clientUpdateProduct,
  clientVisionProduct,
  type DocAiStatusResponse,
} from "@/lib/client";
import { normalizeUnit, qtyLabel } from "@/lib/catalog";
import { useStoreData } from "@/lib/store-context";
import type { StockMovement } from "@/lib/store-types";
import type { Product, Unit } from "@/lib/types";
import { Icon } from "./icons";
import { ProductEditor } from "./ProductEditor";
import { QRLabels } from "./QRLabels";
import { QRScanner } from "./QRScanner";

const UNITS: Unit[] = ["kg", "g", "L", "ml", "pcs", "pack", "dozen"];

interface PreviewRow {
  key: string;
  include: boolean;
  name: string;
  unit: Unit;
  stock: number;
  price: number;
}

type Stage = "idle" | "uploading" | "processing" | "scanning" | "review" | "importing";

function guessUnit(name: string, fromDoc: string | null | undefined): Unit {
  const direct = normalizeUnit(fromDoc);
  if (direct) return direct;
  const m = name.match(/\b(\d+(?:\.\d+)?\s*)?(kg|g|ml|ltr|litre|litre|l|pcs|pack|dozen)\b/i);
  if (m) {
    const unit = normalizeUnit(m[2]);
    if (unit) return unit;
  }
  return "pcs";
}

function daysToExpiry(expiry?: string): number | null {
  if (!expiry) return null;
  const diff = new Date(expiry).getTime() - Date.now();
  if (!Number.isFinite(diff)) return null;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function StockPanel() {
  const { data: state, refresh } = useStoreData();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const visionRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState("");
  const [aiResults, setAiResults] = useState<Product[] | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const searchSeqRef = useRef(0);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [jobId, setJobId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [docMeta, setDocMeta] = useState<{
    kind: string;
    supplier: string;
    pages: number | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editor, setEditor] = useState<{
    product?: Product | null;
    initialBarcode?: string;
  } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [labelIds, setLabelIds] = useState<string[] | null>(null);
  const [scanProduct, setScanProduct] = useState<Product | null>(null);
  const [scanCount, setScanCount] = useState("");
  const [scanBusy, setScanBusy] = useState(false);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [showActivity, setShowActivity] = useState(false);

  useEffect(() => {
    let cancelled = false;
    clientStockMovements(40)
      .then((res) => {
        if (!cancelled) setMovements(res.movements);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Poll the Document AI job while it runs.
  useEffect(() => {
    if (stage !== "processing" || !jobId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      try {
        const res: DocAiStatusResponse = await clientDocAiStatus(jobId);
        if (cancelled) return;
        setAttempt((a) => a + 1);
        if (res.terminal) {
          if (res.status === "completed" || res.status === "partially_completed") {
            const kind = (res.result?.document_kind ?? "document").toString();
            const items = res.result?.items ?? [];
            const mapped: PreviewRow[] = items
              .filter((it) => (it.name ?? "").trim().length > 0)
              .map((it, idx) => {
                const name = (it.name ?? "").trim();
                const rate = typeof it.rate === "number" ? it.rate : null;
                const amount = typeof it.amount === "number" ? it.amount : null;
                const quantity = typeof it.quantity === "number" ? it.quantity : null;
                let price = rate ?? 0;
                if (!price && amount && quantity && quantity > 0) {
                  price = amount / quantity;
                }
                const fallbackStock = kind.includes("invoice") ? Math.max(1, quantity ?? 1) : 6;
                const docUnit = normalizeUnit(it.unit);
                const isPriceList = kind.toLowerCase().includes("price");
                const unit: Unit = isPriceList
                  ? docUnit && docUnit !== "g" && docUnit !== "ml"
                    ? docUnit
                    : "pack"
                  : docUnit ?? guessUnit(name, it.unit);
                return {
                  key: `row_${idx}_${Date.now()}`,
                  include: true,
                  name,
                  unit,
                  stock: Math.max(1, Math.round(isPriceList ? 6 : quantity ?? fallbackStock)),
                  price: Math.round(price * 100) / 100,
                };
              });
            setRows(mapped);
            setDocMeta({
              kind,
              supplier: (res.result?.supplier_name ?? "").toString(),
              pages:
                typeof res.usage?.pages_processed === "number"
                  ? (res.usage.pages_processed as number)
                  : null,
            });
            setStage("review");
          } else {
            setError(`Sarvam Vision could not read this document (${res.status}). Try a clearer photo.`);
            setStage("idle");
          }
          return;
        }
        timer = setTimeout(poll, 1600);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not check the extraction job.");
          setStage("idle");
        }
      }
    };

    timer = setTimeout(poll, 900);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [stage, jobId]);

  const products = useMemo(() => state?.products ?? [], [state]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    if (aiResults) return aiResults;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.aliases.some((a) => a.toLowerCase().includes(q))
    );
  }, [products, search, aiResults]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  function onSearchChange(value: string) {
    setSearch(value);
    setAiResults(null);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    const q = value.trim();
    if (q.length < 2) {
      setAiBusy(false);
      return;
    }
    const seq = ++searchSeqRef.current;
    setAiBusy(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await clientProductSearch(q);
        if (searchSeqRef.current !== seq) return;
        setAiResults(res.products);
      } catch {
        if (searchSeqRef.current === seq) setAiResults(null);
      } finally {
        if (searchSeqRef.current === seq) setAiBusy(false);
      }
    }, 350);
  }

  if (!state) return null;
  const isDemo = state.store.slug === "demo";

  async function loadMovements() {
    setMovementsLoading(true);
    try {
      const res = await clientStockMovements(40);
      setMovements(res.movements);
    } catch {
      // ignore; stock list still reflects the change
    } finally {
      setMovementsLoading(false);
    }
  }

  function handleScanResult(code: string) {
    setScannerOpen(false);
    const raw = code.trim();
    if (!raw) return;
    const lower = raw.toLowerCase();
    const qrId = lower.startsWith("slp:") ? raw.slice(4) : null;
    const match = products.find((p) =>
      qrId ? p.id === qrId : p.id === raw || p.barcode === raw || p.barcode?.toLowerCase() === lower
    );
    if (match) {
      setScanProduct(match);
      setScanCount(String(match.stock));
      return;
    }
    if (qrId) {
      setError("That QR label doesn't match a product in this shop.");
      return;
    }
    setEditor({ initialBarcode: raw });
    setNotice("New code scanned — add this product to your catalog.");
  }

  async function applyScannedStock(delta?: number, exact?: number) {
    if (!scanProduct) return;
    setScanBusy(true);
    setError(null);
    try {
      const res = await clientUpdateProduct(scanProduct.id, {
        ...(exact !== undefined
          ? { stock: Math.max(0, exact), reason: "QR stock count", source: "qr" }
          : { stockDelta: delta || 0, reason: "QR stock update", source: "qr" }),
      });
      await refresh();
      await loadMovements();
      setScanProduct(res.product);
      setScanCount(String(res.product.stock));
      setNotice(`${res.product.name} — stock now ${qtyLabel(res.product.stock, res.product.unit)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update stock.");
    } finally {
      setScanBusy(false);
    }
  }

  async function onProductSaved(product: Product, created: boolean) {
    setEditor(null);
    await refresh();
    await loadMovements();
    setNotice(created ? `${product.name} added to your catalog.` : `${product.name} updated.`);
  }

  async function removeProduct(product: Product) {
    if (!window.confirm(`Delete "${product.name}" from your catalog?`)) return;
    try {
      await clientDeleteProduct(product.id);
      await refresh();
      await loadMovements();
      setNotice(`${product.name} deleted.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the product.");
    }
  }

  async function startExtract(file: File) {
    setError(null);
    setNotice(null);
    setRows([]);
    setDocMeta(null);
    setStage("uploading");
    try {
      const res = await clientDocAiExtract(file, "en-IN");
      setJobId(res.jobId);
      setAttempt(0);
      setStage("processing");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the document.");
      setStage("idle");
    }
  }

  async function useSampleRateList() {
    if (stage !== "idle" && stage !== "review") return;
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/demo/rate-list.png");
      if (!res.ok) throw new Error("Sample rate list image is missing.");
      const blob = await res.blob();
      const file = new File([blob], "rate-list.png", { type: blob.type || "image/png" });
      await startExtract(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the sample rate list.");
    }
  }

  async function startVision(file: File) {
    setError(null);
    setNotice(null);
    setRows([]);
    setDocMeta(null);
    setStage("scanning");
    try {
      const res = await clientVisionProduct(file);
      const item = res.item;
      const unit = (UNITS.includes(item.unit as Unit) ? item.unit : "pcs") as Unit;
      setRows([
        {
          key: `vision_${Date.now()}`,
          include: true,
          name: item.name,
          unit,
          stock: item.stock,
          price: item.price,
        },
      ]);
      setDocMeta({
        kind: "Gemma 4 vision · product photo",
        supplier: item.brand || item.category || "",
        pages: null,
      });
      if (item.priceVisible === false) {
        setNotice("Price wasn't visible in the photo — please check the price before adding.");
      }
      setStage("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the product photo.");
      setStage("idle");
    }
  }

  function updateRow(key: string, patch: Partial<PreviewRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function commitImport() {
    const included = rows.filter((r) => r.include && r.name.trim().length > 0);
    if (included.length === 0) {
      setError("Select at least one row to import.");
      return;
    }
    const source = docMeta?.kind.toLowerCase().includes("gemma") ? "Gemma 4 vision" : "Sarvam Vision";
    setStage("importing");
    try {
      const res = await clientImportProducts(
        included.map((row) => ({
          name: row.name.trim(),
          unit: row.unit,
          stock: Math.max(0, Number(row.stock) || 0),
          price: Math.max(0, Number(row.price) || 0),
        }))
      );
      await refresh();
      await loadMovements();
      setRows([]);
      setDocMeta(null);
      setJobId(null);
      setStage("idle");
      setNotice(
        `${source} import done — ${res.added} new item${res.added === 1 ? "" : "s"} added, ${res.updated} updated.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import these items.");
      setStage("review");
    }
  }

  async function adjustStock(productId: string, delta: number) {
    try {
      await clientAdjustStock(productId, delta, { reason: "quick adjust", source: "console" });
      await refresh();
      await loadMovements();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update stock.");
    }
  }

  const includedCount = rows.filter((r) => r.include).length;
  const busyWithDoc =
    stage === "uploading" || stage === "processing" || stage === "scanning";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-extrabold tracking-tight text-ink">Stock &amp; rate list</h2>
          <p className="text-[12px] text-ink/50">
            Snap a rate list or supplier bill — Sarvam Vision turns it into catalog items.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search items, brands, aliases…"
            className="h-9 w-full rounded-full border-2 border-ink/15 bg-white pl-9 pr-3 text-[12.5px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
            aria-label="Search catalog"
          />
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/35">
            <Icon name="box" size={15} />
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setEditor({})}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-3 py-1.5 text-[11.5px] font-extrabold text-ink shadow-[2px_2px_0_0_var(--ink)] transition-colors hover:bg-[#f6cd67]"
        >
          <Icon name="plus" size={13} /> Add product
        </button>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-3 py-1.5 text-[11.5px] font-extrabold text-paper shadow-[2px_2px_0_0_var(--saffron)]"
        >
          <Icon name="qr" size={13} /> Scan QR for stock
        </button>
        <button
          type="button"
          onClick={() => setLabelIds(products.map((p) => p.id))}
          disabled={products.length === 0}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink border-dashed bg-white px-3 py-1.5 text-[11.5px] font-bold text-ink transition-colors hover:bg-cream disabled:opacity-40"
        >
          <Icon name="qr" size={13} /> Print QR labels
        </button>
        <button
          type="button"
          onClick={() => {
            setShowActivity((v) => !v);
            if (!showActivity) void loadMovements();
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-white px-3 py-1.5 text-[11.5px] font-bold text-ink/65 hover:border-ink/40 hover:text-ink"
        >
          <Icon name="clock" size={13} /> Stock activity
        </button>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-forest/25 bg-[#EEF5EF] px-3 py-2.5 text-[12.5px] font-semibold text-forest">
          <span className="flex items-center gap-2">
            <Icon name="check" size={15} /> {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      {error && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-clay/30 bg-[#FBEADF] px-3 py-2 text-[12px] text-clay">
          <span>{error}</span>
          <button type="button" className="font-bold" onClick={() => setError(null)}>
            ×
          </button>
        </div>
      )}

      {products.length === 0 && (
        <section className="rounded-2xl border-2 border-dashed border-ink/25 bg-white p-5 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border-2 border-ink bg-mustard text-ink shadow-[3px_3px_0_0_var(--ink)]">
            <Icon name="box" size={22} />
          </div>
          <h3 className="mt-3 text-[16px] font-extrabold text-ink">Add your first products</h3>
          <p className="mx-auto mt-1 max-w-[520px] text-[12.5px] leading-relaxed text-ink/55">
            Your shop starts clean — add your real catalog. Scan a rate list or supplier bill,
            scan a product barcode/QR, or add items manually. Then print QR labels to update stock
            from your phone in seconds.
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setEditor({})}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-3.5 py-2 text-[12px] font-extrabold text-paper"
            >
              <Icon name="plus" size={13} /> Add product manually
            </button>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-white px-3.5 py-2 text-[12px] font-extrabold text-ink"
            >
              <Icon name="qr" size={13} /> Scan barcode / QR
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-white px-3.5 py-2 text-[12px] font-extrabold text-ink"
            >
              <Icon name="upload" size={13} /> Upload rate list / bill
            </button>
          </div>
        </section>
      )}

      {/* Document AI card */}
      <section className="rounded-2xl border-2 border-ink bg-white p-4 shadow-[4px_4px_0_0_var(--ink)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-ink bg-spark/25 text-ink">
              <Icon name="doc" size={17} />
            </span>
            <div>
              <h3 className="text-[14px] font-extrabold text-ink">
                Snap rate list / supplier invoice
              </h3>
              <p className="mt-0.5 max-w-[560px] text-[12px] leading-relaxed text-ink/55">
                Snap a rate list or supplier invoice with Sarvam Vision (Document AI), or scan a
                product pack/price tag with Gemma 4 vision. You review every row before it touches
                your catalog.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {isDemo && (
              <button
                type="button"
                onClick={useSampleRateList}
                disabled={stage !== "idle" && stage !== "review"}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-3 py-1.5 text-[11.5px] font-extrabold text-ink transition-all hover:bg-[#f6cd67] disabled:opacity-45"
                style={{ boxShadow: "2px 2px 0 0 var(--ink)" }}
              >
                <Icon name="sparkle" size={13} /> Try sample rate list
              </button>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={stage !== "idle" && stage !== "review"}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink border-dashed bg-cream px-3 py-1.5 text-[11.5px] font-bold text-ink transition-colors hover:bg-white disabled:opacity-45"
            >
              <Icon name="upload" size={13} /> Upload image / PDF
            </button>
            <button
              type="button"
              onClick={() => visionRef.current?.click()}
              disabled={stage !== "idle" && stage !== "review"}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink border-dashed bg-cream px-3 py-1.5 text-[11.5px] font-bold text-ink transition-colors hover:bg-white disabled:opacity-45"
            >
              <Icon name="sparkle" size={13} /> Scan product photo
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/tiff,application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) startExtract(file);
              }}
            />
            <input
              ref={visionRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void startVision(file);
              }}
            />
          </div>
        </div>

        {busyWithDoc && (
          <div className="mt-3 rounded-xl border border-ink/10 bg-cream/70 p-3.5">
            <div className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
              <span className="typing-dot" />
              <span className="typing-dot" style={{ animationDelay: "0.15s" }} />
              <span className="typing-dot" style={{ animationDelay: "0.3s" }} />
              {stage === "uploading"
                ? "Uploading to Sarvam Vision…"
                : stage === "scanning"
                ? "Gemma 4 reading the product photo…"
                : `Sarvam Vision reading the document… attempt ${Math.max(1, attempt)}`}
            </div>
            <p className="mt-1 text-[11.5px] text-ink/45">
              {stage === "scanning"
                ? "Usually takes 2–5 seconds."
                : "Usually takes 5–15 seconds. This job keeps running while you look around."}
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
              <div className="progress-stripe h-full w-full" />
            </div>
          </div>
        )}

        {stage === "review" && rows.length > 0 && (
          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-ink/50">
              <span className="inline-flex items-center gap-1 rounded-full border border-ink/10 bg-cream px-2 py-0.5">
                <Icon name="prism" size={11} /> Sarvam Vision · Extract
              </span>
              {docMeta?.kind && (
                <span className="rounded-full border border-ink/10 bg-cream px-2 py-0.5">
                  {docMeta.kind.replace(/_/g, " ")}
                </span>
              )}
              {docMeta?.supplier && (
                <span className="rounded-full border border-ink/10 bg-cream px-2 py-0.5">
                  {docMeta.supplier}
                </span>
              )}
              {docMeta?.pages != null && (
                <span className="rounded-full border border-ink/10 bg-cream px-2 py-0.5">
                  {docMeta.pages} page{docMeta.pages === 1 ? "" : "s"} read
                </span>
              )}
            </div>

            <div className="mt-2 overflow-x-auto rounded-xl border border-ink/10">
              <table className="w-full min-w-[620px] text-left text-[12.5px]">
                <thead className="bg-cream text-[10px] font-bold uppercase tracking-wide text-ink/45">
                  <tr>
                    <th className="w-8 px-2 py-2" />
                    <th className="px-2 py-2">Item name</th>
                    <th className="px-2 py-2">Unit</th>
                    <th className="px-2 py-2">Stock qty</th>
                    <th className="px-2 py-2">Price ₹</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/8">
                  {rows.map((row) => (
                    <tr key={row.key} className={row.include ? "" : "opacity-40"}>
                      <td className="px-2 py-1.5 align-middle">
                        <input
                          type="checkbox"
                          checked={row.include}
                          onChange={(e) => updateRow(row.key, { include: e.target.checked })}
                          className="h-4 w-4 accent-[color:var(--forest)]"
                          aria-label={`Include ${row.name}`}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          value={row.name}
                          onChange={(e) => updateRow(row.key, { name: e.target.value })}
                          className="w-full min-w-[160px] rounded-md border border-transparent bg-transparent px-1.5 py-1 font-semibold text-ink outline-none hover:border-ink/15 focus:border-ink focus:bg-white"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          value={row.unit}
                          onChange={(e) => updateRow(row.key, { unit: e.target.value as Unit })}
                          className="rounded-md border border-ink/15 bg-white px-1.5 py-1 text-[12px] font-semibold text-ink outline-none focus:border-ink"
                        >
                          {UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={0}
                          value={row.stock}
                          onChange={(e) =>
                            updateRow(row.key, { stock: Number(e.target.value) || 0 })
                          }
                          className="w-20 rounded-md border border-ink/15 bg-white px-2 py-1 text-[12px] font-semibold text-ink outline-none focus:border-ink"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={row.price}
                          onChange={(e) =>
                            updateRow(row.key, { price: Number(e.target.value) || 0 })
                          }
                          className="w-24 rounded-md border border-ink/15 bg-white px-2 py-1 text-[12px] font-semibold text-ink outline-none focus:border-ink"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] text-ink/50">
                {includedCount} of {rows.length} rows selected · prices update existing items, stock is added
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRows([]);
                    setDocMeta(null);
                    setStage("idle");
                    setJobId(null);
                  }}
                  className="rounded-full border border-ink/20 bg-white px-3 py-1.5 text-[11.5px] font-bold text-ink/60 hover:border-ink/40 hover:text-ink"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={commitImport}
                  disabled={includedCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 py-1.5 text-[12px] font-extrabold text-paper transition-all hover:bg-forest disabled:opacity-45"
                >
                  <Icon name="check" size={14} /> Add {includedCount} item{includedCount === 1 ? "" : "s"} to catalog
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Catalog table */}
      <div className="overflow-hidden rounded-2xl border-2 border-ink/10 bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-ink/10 bg-cream/60 px-4 py-2.5">
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink/45">
            Catalog · {filtered.length} of {products.length} items
            {aiBusy ? " · finding…" : aiResults ? " · AI ranked" : ""}
          </span>
          <span className="hidden items-center gap-1 text-[10.5px] font-semibold text-ink/35 sm:inline-flex">
            <Icon name="box" size={12} /> Low stock &amp; expiry flagged automatically
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[12.5px]">
            <thead className="bg-white text-[10px] font-bold uppercase tracking-wide text-ink/40">
              <tr className="border-b border-ink/8">
                <th className="px-4 py-2.5">Item</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5">Stock</th>
                <th className="px-3 py-2.5">Price</th>
                <th className="px-4 py-2.5">Expiry</th>
                <th className="px-3 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/6">
              {filtered.map((p) => {
                const low = p.stock <= p.lowStockAt;
                const expDays = daysToExpiry(p.expiry);
                const expiring = expDays != null && expDays <= 4;
                return (
                  <tr key={p.id} className="group transition-colors hover:bg-cream/50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-ink">{p.name}</div>
                      <div className="mt-0.5 truncate text-[10.5px] text-ink/40">
                        {p.aliases.slice(0, 4).join(" · ")}
                        {p.barcode ? ` · ${p.barcode}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full border border-ink/10 bg-cream px-2 py-0.5 text-[10.5px] font-semibold text-ink/55">
                        {p.category}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => adjustStock(p.id, -1)}
                          className="grid h-6 w-6 place-items-center rounded-md border border-ink/15 bg-white text-ink/60 hover:border-ink hover:text-ink"
                          aria-label={`Decrease ${p.name} stock`}
                        >
                          <Icon name="minus" size={11} />
                        </button>
                        <span
                          className={[
                            "min-w-[64px] text-center font-extrabold",
                            low ? "text-clay" : "text-ink",
                          ].join(" ")}
                        >
                          {qtyLabel(p.stock, p.unit)}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustStock(p.id, 1)}
                          className="grid h-6 w-6 place-items-center rounded-md border border-ink/15 bg-white text-ink/60 hover:border-ink hover:text-ink"
                          aria-label={`Increase ${p.name} stock`}
                        >
                          <Icon name="plus" size={11} />
                        </button>
                      </div>
                      {low && (
                        <span className="mt-1 inline-block rounded-full bg-[#FBEADF] px-2 py-0.5 text-[10px] font-extrabold text-clay">
                          Low · reorder at {p.lowStockAt}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-extrabold text-ink">
                      ₹{p.price}
                      <span className="ml-1 text-[10px] font-semibold text-ink/35">/ {p.unit}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      {p.expiry ? (
                        <span
                          className={[
                            "rounded-full px-2 py-0.5 text-[10.5px] font-bold",
                            expiring
                              ? "bg-[#FDF1CC] text-ink"
                              : "bg-cream text-ink/45",
                          ].join(" ")}
                        >
                          {new Date(p.expiry).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                          })}
                          {expiring ? ` · ${expDays}d left` : ""}
                        </span>
                      ) : (
                        <span className="text-ink/25">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setLabelIds([p.id])}
                          className="grid h-7 w-7 place-items-center rounded-md border border-ink/15 bg-white text-ink/60 hover:border-ink hover:text-ink"
                          aria-label={`Print QR label for ${p.name}`}
                          title="QR label"
                        >
                          <Icon name="qr" size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setScanProduct(p)}
                          className="rounded-full border border-ink/15 bg-white px-2 py-1 text-[10.5px] font-extrabold text-ink/65 hover:border-ink hover:text-ink"
                          title="Quick stock update"
                        >
                          Stock
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditor({ product: p })}
                          className="grid h-7 w-7 place-items-center rounded-md border border-ink/15 bg-white text-ink/60 hover:border-ink hover:text-ink"
                          aria-label={`Edit ${p.name}`}
                          title="Edit product"
                        >
                          <Icon name="gear" size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeProduct(p)}
                          className="grid h-7 w-7 place-items-center rounded-md border border-clay/20 bg-white text-clay/70 hover:border-clay hover:text-clay"
                          aria-label={`Delete ${p.name}`}
                          title="Delete product"
                        >
                          <Icon name="trash" size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <div className="px-4 py-8 text-center text-[12.5px] text-ink/50">
            {products.length === 0 ? "No items yet — add your first product above." : `Koi item nahi mila for “${search}”.`}
          </div>
        )}
      </div>

      {showActivity && (
        <div className="overflow-hidden rounded-2xl border-2 border-ink/10 bg-white">
          <div className="flex items-center justify-between gap-2 border-b border-ink/10 bg-cream/60 px-4 py-2.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink/45">
              Recent stock activity
            </span>
            <button
              type="button"
              onClick={() => void loadMovements()}
              disabled={movementsLoading}
              className="rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink/60 hover:border-ink/40 hover:text-ink disabled:opacity-40"
            >
              {movementsLoading ? "Loading…" : "Refresh"}
            </button>
          </div>
          {movements.length === 0 ? (
            <p className="px-4 py-6 text-center text-[12px] text-ink/45">
              No stock changes logged yet. Adjustments from QR scans and the console appear here.
            </p>
          ) : (
            <ul className="divide-y divide-ink/6">
              {movements.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2 text-[12px]">
                  <div className="min-w-0">
                    <div className="truncate font-bold text-ink">{m.productName}</div>
                    <div className="text-[10.5px] text-ink/45">
                      {m.reason.replace(/_/g, " ")} · {m.source} ·{" "}
                      {new Date(m.createdAt).toLocaleString("en-IN", {
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                  <span
                    className={
                      m.delta > 0
                        ? "shrink-0 font-extrabold text-forest"
                        : "shrink-0 font-extrabold text-clay"
                    }
                  >
                    {m.delta > 0 ? "+" : ""}
                    {m.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {editor && (
        <ProductEditor
          product={editor.product ?? null}
          initialBarcode={editor.initialBarcode}
          onClose={() => setEditor(null)}
          onSaved={(p, created) => void onProductSaved(p, created)}
        />
      )}

      {scannerOpen && (
        <QRScanner onResult={handleScanResult} onClose={() => setScannerOpen(false)} />
      )}

      {labelIds && labelIds.length > 0 && (
        <QRLabels
          products={products.filter((p) => labelIds.includes(p.id))}
          storeName={state.store.name}
          onClose={() => setLabelIds(null)}
        />
      )}

      {scanProduct && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/60 p-3 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Quick stock update"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setScanProduct(null);
          }}
        >
          <div className="w-full max-w-[400px] rounded-[24px] border-2 border-ink bg-white p-4 shadow-[5px_5px_0_0_var(--ink)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink">
                  <Icon name="qr" size={16} />
                </span>
                <div>
                  <h3 className="text-[15px] font-extrabold text-ink">Quick stock update</h3>
                  <p className="text-[11px] text-ink/50">Scan · count · update in seconds.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setScanProduct(null)}
                aria-label="Close stock update"
                className="grid h-8 w-8 place-items-center rounded-full border border-ink/20 text-ink/60 hover:border-ink hover:text-ink"
              >
                <Icon name="x" size={14} />
              </button>
            </div>

            <div className="mt-3 rounded-xl border border-ink/10 bg-cream/60 p-3 text-center">
              <div className="text-[14px] font-extrabold text-ink">{scanProduct.name}</div>
              <div className="mt-1 text-[28px] font-extrabold leading-none tracking-tight text-ink">
                {qtyLabel(scanProduct.stock, scanProduct.unit)}
              </div>
              <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-wide text-ink/40">
                stock on hand
              </div>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2">
              {[-10, -1, 1, 10].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={scanBusy}
                  onClick={() => void applyScannedStock(d)}
                  className={[
                    "rounded-xl border-2 px-2 py-2 text-[13px] font-extrabold transition-colors disabled:opacity-45",
                    d > 0
                      ? "border-forest/30 bg-[#DFF1E7] text-forest hover:bg-[#cde8d9]"
                      : "border-clay/30 bg-[#FBEADF] text-clay hover:bg-[#f7dcc9]",
                  ].join(" ")}
                >
                  {d > 0 ? `+${d}` : d}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const exact = Number(scanCount);
                if (Number.isFinite(exact)) void applyScannedStock(undefined, Math.max(0, exact));
              }}
              className="mt-3 flex items-end gap-2"
            >
              <label className="min-w-0 flex-1">
                <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                  Or set exact count
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.001"
                  value={scanCount}
                  onChange={(e) => setScanCount(e.target.value)}
                  className="h-10 w-full rounded-xl border-2 border-ink/15 bg-white px-3 text-[13px] font-bold text-ink outline-none focus:border-ink"
                />
              </label>
              <button
                type="submit"
                disabled={scanBusy}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-3.5 text-[12px] font-extrabold text-paper disabled:opacity-45"
              >
                {scanBusy ? "Saving…" : "Set count"}
              </button>
            </form>
            <p className="mt-2 text-[10.5px] text-ink/40">
              Every change is logged in Stock activity with source “qr”.
            </p>
            {error && <p className="mt-1 text-[11.5px] font-semibold text-clay">{error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
