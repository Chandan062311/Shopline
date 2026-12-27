"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { clientResetDemo, clientUpdateStore } from "@/lib/client";
import { formatMoney, khataBalances, todayStart } from "@/lib/catalog";
import { LANGS } from "@/lib/language";
import { useStoreData } from "@/lib/store-context";
import type { LangCode } from "@/lib/types";
import { AskBar } from "./AskBar";
import { AgentsPanel } from "./AgentsPanel";
import { CustomerChat } from "./CustomerChat";
import { CustomersPanel } from "./CustomersPanel";
import { Icon, type IconName } from "./icons";
import { KhataPanel } from "./KhataPanel";
import { OrdersPanel } from "./OrdersPanel";
import { RestockPanel } from "./RestockPanel";
import { SettingsPanel } from "./SettingsPanel";
import { StockPanel } from "./StockPanel";

type Tab = "orders" | "customers" | "khata" | "stock" | "restock" | "agents" | "settings";

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "orders", label: "Orders", icon: "receipt" },
  { id: "customers", label: "Customers", icon: "users" },
  { id: "khata", label: "Khata", icon: "wallet" },
  { id: "stock", label: "Stock", icon: "box" },
  { id: "restock", label: "Restock", icon: "truck" },
  { id: "agents", label: "Agents", icon: "sparkle" },
  { id: "settings", label: "Channels", icon: "gear" },
];

const SARVAM_CHIPS = [
  "Saaras v4",
  "Bulbul v4",
  "Sarvam 105B",
  "Prism",
  "Sarvam Vision",
  "EmbeddingGemma 2",
  "Gemma 4",
  "Voice Agents",
  "Translate",
];

function daysToExpiry(expiry?: string): number | null {
  if (!expiry) return null;
  const diff = new Date(expiry).getTime() - Date.now();
  if (!Number.isFinite(diff)) return null;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function StoreConsole() {
  const { data: state, loading, error, refresh } = useStoreData();
  const [tab, setTab] = useState<Tab>("orders");
  const [chatOpen, setChatOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const prevCountRef = useRef<number | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!state) return;
    const count = state.orders.length;
    if (prevCountRef.current === null) {
      prevCountRef.current = count;
      return;
    }
    if (count > prevCountRef.current) {
      prevCountRef.current = count;
      const newest = [...state.orders].sort((a, b) => b.createdAt - a.createdAt)[0];
      setToast(
        `New order ${newest?.code ?? ""} · ${newest?.customerName ?? "Customer"} · ${formatMoney(
          newest?.total ?? 0
        )}`
      );
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToast(null), 4800);
      return;
    }
    prevCountRef.current = count;
  }, [state]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!chatOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setChatOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chatOpen]);

  if (!state) {
    return (
      <div className="grid min-h-dvh place-items-center bg-paper">
        {error && !loading ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <p className="text-[13px] font-bold text-clay">{error}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="rounded-full border-2 border-ink bg-mustard px-4 py-1.5 text-[12px] font-extrabold text-ink shadow-[2px_2px_0_0_var(--ink)]"
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[13px] font-bold text-ink/50">
            <span className="typing-dot" />
            <span className="typing-dot" style={{ animationDelay: "0.15s" }} />
            <span className="typing-dot" style={{ animationDelay: "0.3s" }} />
            Loading your store…
          </div>
        )}
      </div>
    );
  }

  const start = todayStart();
  const isDemo =
    state.store.slug === "demo" || state.user.email === "demo@shopline.app";
  const todaysOrders = state.orders.filter((o) => o.createdAt >= start && o.status !== "cancelled");
  const revenueToday = Math.round(todaysOrders.reduce((s, o) => s + o.total, 0) * 100) / 100;
  const activeOrders = state.orders.filter(
    (o) => o.status === "confirmed" || o.status === "packing" || o.status === "out_for_delivery"
  ).length;
  const deliveredToday = todaysOrders.filter((o) => o.status === "delivered").length;
  const balances = khataBalances(state.khata);
  const khataTotal = Math.round(balances.reduce((s, b) => s + b.balance, 0) * 100) / 100;
  const lowStock = state.products.filter((p) => p.stock <= p.lowStockAt);
  const expiring = state.products.filter((p) => {
    const d = daysToExpiry(p.expiry);
    return d != null && d <= 4;
  });

  const dateLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const navBadge: Record<Tab, number | null> = {
    orders: activeOrders || null,
    customers: null,
    khata: balances.length || null,
    stock: lowStock.length || null,
    restock: lowStock.length || null,
    agents: null,
    settings: null,
  };

  async function setOwnerLang(lang: LangCode) {
    try {
      await clientUpdateStore({ ownerLang: lang });
      await refresh();
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not update language");
      setTimeout(() => setToast(null), 2500);
    }
  }

  async function saveStoreName() {
    const next = (nameDraft ?? state!.store.name).trim();
    setNameDraft(null);
    if (!next || next === state!.store.name) return;
    try {
      await clientUpdateStore({ name: next });
      await refresh();
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not rename store");
      setTimeout(() => setToast(null), 2500);
    }
  }

  async function resetDemo() {
    if (!window.confirm("Reset the demo store back to seed data? This clears live orders and chat.")) return;
    try {
      await clientResetDemo();
      window.location.reload();
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not reset demo data");
      setTimeout(() => setToast(null), 2500);
    }
  }

  return (
    <div className="min-h-dvh bg-paper">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-40 bg-gradient-to-b from-[#FBEFD9] to-transparent opacity-70" />

      <div className="relative mx-auto flex max-w-[1620px] gap-4 px-3 py-4 sm:px-4 lg:px-5">
        {/* Sidebar */}
        <aside className="no-scrollbar sticky top-4 hidden h-[calc(100dvh-2rem)] w-[232px] shrink-0 flex-col overflow-y-auto rounded-[26px] border-2 border-ink bg-forest p-4 text-paper shadow-[5px_5px_0_0_var(--ink)] lg:flex">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink shadow-[2px_2px_0_0_var(--ink)]">
              <Icon name="shop" size={19} />
            </span>
            <span>
              <span className="block text-[17px] font-extrabold leading-none tracking-tight">
                Shopline
              </span>
              <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.16em] text-mint/80">
                Dukaan ki awaaz
              </span>
            </span>
          </Link>

          <div className="mt-4 rounded-2xl border border-white/15 bg-black/15 p-3">
            <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-paper/50">
              Your store
            </label>
            <input
              value={nameDraft ?? state.store.name}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => void saveStoreName()}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
              className="mt-1 w-full border-b border-dashed border-white/25 bg-transparent pb-1 text-[13.5px] font-bold text-paper outline-none placeholder:text-paper/40 focus:border-mustard"
              aria-label="Store name"
            />
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold text-paper/55">Shop language</span>
              <select
                value={state.store.ownerLang}
                onChange={(e) => setOwnerLang(e.target.value as LangCode)}
                className="rounded-lg border border-white/20 bg-forest px-2 py-1 text-[11.5px] font-semibold text-paper outline-none focus:border-mustard"
                aria-label="Shop language"
              >
                {LANGS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.native}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <nav className="mt-4 space-y-1">
            {TABS.map((t) => {
              const active = tab === t.id;
              const badge = navBadge[t.id];
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={[
                    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-bold transition-colors",
                    active
                      ? "bg-paper text-ink shadow-[2px_2px_0_0_var(--ink)]"
                      : "text-paper/70 hover:bg-white/10 hover:text-paper",
                  ].join(" ")}
                >
                  <Icon name={t.icon} size={17} />
                  <span className="flex-1">{t.label}</span>
                  {badge != null && (
                    <span
                      className={[
                        "rounded-full px-1.5 py-0.5 text-[10.5px] font-extrabold",
                        active ? "bg-ink text-paper" : "bg-mustard text-ink",
                      ].join(" ")}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto space-y-2.5">
            <div className="rounded-2xl border border-white/15 bg-black/15 p-3">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg border border-ink bg-mustard text-ink">
                  <Icon name="phone" size={14} />
                </span>
                <div>
                  <div className="text-[12px] font-extrabold text-paper">Test customer window</div>
                  <div className="text-[10px] text-paper/50">Try voice orders on this device</div>
                </div>
              </div>
              <div className="mt-2.5 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  className="flex-1 rounded-full border-2 border-ink bg-mustard px-2 py-1.5 text-[11px] font-extrabold text-ink transition-colors hover:bg-[#f6cd67]"
                >
                  Open test window
                </button>
                <Link
                  href={`/s/${state.store.slug}`}
                  target="_blank"
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/25 text-paper/75 transition-colors hover:bg-white/10 hover:text-paper"
                  title="Open customer link in new tab"
                  aria-label="Open customer link in new tab"
                >
                  <Icon name="arrow" size={14} />
                </Link>
              </div>
            </div>

            <div>
              <div className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-paper/40">
                Built with Sarvam
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {SARVAM_CHIPS.map((c) => (
                  <span
                    key={c}
                    className="rounded-full border border-white/15 bg-white/5 px-1.5 py-0.5 text-[9.5px] font-semibold text-paper/65"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>

            {isDemo ? (
              <div className="space-y-2">
                <Link
                  href="/login?mode=signup"
                  className="flex w-full items-center justify-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-2 py-1.5 text-[10.5px] font-extrabold text-ink transition-colors hover:bg-[#f6cd67]"
                >
                  Create your own shop <Icon name="arrow" size={11} />
                </Link>
                <button
                  type="button"
                  onClick={() => void resetDemo()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 px-2 py-1.5 text-[10.5px] font-semibold text-paper/50 transition-colors hover:border-white/35 hover:text-paper/80"
                >
                  <Icon name="refresh" size={11} /> Reset demo data
                </button>
              </div>
            ) : (
              <div className="truncate px-1 text-center text-[10px] font-medium text-paper/40">
                Signed in · {state.user.email}
              </div>
            )}
          </div>
        </aside>

        {/* Main */}
        <main className="min-w-0 flex-1 space-y-3">
          {/* Mobile brand bar */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-ink bg-forest px-3.5 py-2.5 text-paper shadow-[3px_3px_0_0_var(--ink)] lg:hidden">
            <Link href="/" className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg border-2 border-ink bg-mustard text-ink">
                <Icon name="shop" size={16} />
              </span>
              <span className="text-[15px] font-extrabold tracking-tight">Shopline</span>
            </Link>
            <span className="rounded-full border border-white/20 px-2 py-0.5 text-[10px] font-semibold text-paper/65">
              {isDemo ? "Demo · dukaan console" : "Dukaan console"}
            </span>
          </div>

          {isDemo && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-ink bg-[#FDF1CC] px-3.5 py-2.5 shadow-[3px_3px_0_0_var(--ink)]">
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold text-ink">
                <span className="rounded-full border border-ink/20 bg-white px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-clay">
                  Demo mode
                </span>
                <span>
                  You&apos;re exploring the shared demo store. Create your own shop to use Shopline
                  for real.
                </span>
              </div>
              <Link
                href="/login?mode=signup"
                className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-ink px-3 py-1.5 text-[11.5px] font-extrabold text-paper shadow-[2px_2px_0_0_var(--saffron)] transition-all hover:bg-forest active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
              >
                Create your shop <Icon name="arrow" size={12} />
              </Link>
            </div>
          )}

          {!isDemo && state.products.length === 0 && (
            <section className="rounded-2xl border-2 border-ink bg-white p-4 shadow-[4px_4px_0_0_var(--ink)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-clay">
                    Set up your shop
                  </p>
                  <h2 className="mt-0.5 text-[16px] font-extrabold tracking-tight text-ink">
                    3 quick steps to start taking orders
                  </h2>
                </div>
                <span className="rounded-full border border-ink/15 bg-cream px-2.5 py-1 text-[10.5px] font-bold text-ink/50">
                  New store
                </span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setTab("stock")}
                  className="rounded-xl border-2 border-ink/10 bg-cream/60 p-3 text-left transition-colors hover:border-ink"
                >
                  <div className="text-[11px] font-extrabold text-clay">Step 1</div>
                  <div className="mt-0.5 text-[13px] font-extrabold text-ink">Add your products</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink/55">
                    Scan a rate list, scan a barcode/QR, or add items manually.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setTab("settings")}
                  className="rounded-xl border-2 border-ink/10 bg-cream/60 p-3 text-left transition-colors hover:border-ink"
                >
                  <div className="text-[11px] font-extrabold text-clay">Step 2</div>
                  <div className="mt-0.5 text-[13px] font-extrabold text-ink">Share your WhatsApp line</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink/55">
                    Your Shopline line is ready — copy your shop link and send it to customers.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  className="rounded-xl border-2 border-ink/10 bg-cream/60 p-3 text-left transition-colors hover:border-ink"
                >
                  <div className="text-[11px] font-extrabold text-clay">Step 3</div>
                  <div className="mt-0.5 text-[13px] font-extrabold text-ink">Try the test window</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink/55">
                    Send a voice note on this device and watch the order land.
                  </p>
                </button>
              </div>
            </section>
          )}

          {!isDemo && state.products.length > 0 && state.sharedWhatsApp?.configured && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-forest/25 bg-[#EEF5EF] px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold text-ink">
                <span className="rounded-full border border-forest/25 bg-white px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-forest">
                  WhatsApp ready
                </span>
                <span>
                  Your Shopline WhatsApp line is ready — share your link with customers so they can
                  order on WhatsApp with a voice note or text.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTab("settings")}
                className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-ink px-3 py-1.5 text-[11.5px] font-extrabold text-paper"
              >
                Share your line <Icon name="arrow" size={12} />
              </button>
            </div>
          )}

          {!isDemo && state.products.length > 0 && !state.sharedWhatsApp?.configured && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-ink/15 bg-[#FDF1CC]/70 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold text-ink">
                <span className="rounded-full border border-ink/20 bg-white px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-clay">
                  WhatsApp
                </span>
                <span>
                  Your Shopline WhatsApp line is being connected — meanwhile test the order flow
                  from Settings.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTab("settings")}
                className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-ink px-3 py-1.5 text-[11.5px] font-extrabold text-paper"
              >
                Open settings <Icon name="arrow" size={12} />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-extrabold uppercase tracking-[0.18em] text-clay">
                Shop console
              </p>
              <h1 className="mt-0.5 text-[21px] font-extrabold leading-tight tracking-tight text-ink sm:text-[26px]">
                Namaste, {state.store.name}
              </h1>
              <p className="mt-0.5 text-[12px] text-ink/45">
                {dateLabel} · {state.products.length} items in catalog
              </p>
            </div>
            <div className="flex items-center gap-2 xl:hidden">
              <button
                type="button"
                onClick={() => setChatOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-3 py-1.5 text-[11.5px] font-bold text-paper"
              >
                <Icon name="phone" size={13} /> Test window
              </button>
            </div>
          </div>

          <AskBar />

          {/* Stats */}
          <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
            <StatCard
              label="Today's orders"
              value={String(todaysOrders.length)}
              sub={`${activeOrders} to fulfil`}
              icon="receipt"
              accent="bg-[#FDF1CC]"
            />
            <StatCard
              label="Revenue today"
              value={formatMoney(revenueToday)}
              sub={`${deliveredToday} delivered`}
              icon="wallet"
              accent="bg-[#DFF1E7]"
            />
            <StatCard
              label="Udhaar out"
              value={formatMoney(khataTotal)}
              sub={`${balances.length} customer${balances.length === 1 ? "" : "s"}`}
              icon="wallet"
              accent="bg-[#FCE7D5]"
            />
            <StatCard
              label="Low stock"
              value={String(lowStock.length)}
              sub={expiring.length ? `${expiring.length} expiring soon` : "expiry ok"}
              icon="box"
              accent="bg-[#E7E9FA]"
            />
          </div>

          {/* Mobile tabs */}
          <nav className="no-scrollbar sticky top-0 z-30 flex gap-1.5 overflow-x-auto rounded-2xl border-2 border-ink/10 bg-white/95 p-1.5 shadow-[0_4px_12px_rgba(21,32,25,0.08)] backdrop-blur lg:hidden">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={[
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors",
                    active ? "bg-ink text-paper" : "text-ink/55 hover:bg-cream",
                  ].join(" ")}
                >
                  <Icon name={t.icon} size={14} />
                  {t.label}
                </button>
              );
            })}
          </nav>

          {/* Active tab */}
          <div className="pb-6">
            {tab === "orders" && <OrdersPanel />}
            {tab === "customers" && <CustomersPanel onOpenSettings={() => setTab("settings")} />}
            {tab === "khata" && <KhataPanel />}
            {tab === "stock" && <StockPanel />}
            {tab === "restock" && <RestockPanel />}
            {tab === "agents" && <AgentsPanel />}
            {tab === "settings" && <SettingsPanel />}
          </div>
        </main>

        {/* Right phone panel (xl+) */}
        <aside className="sticky top-4 hidden h-[calc(100dvh-2rem)] w-[372px] shrink-0 flex-col xl:flex">
          <div className="mb-2 flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-lg border-2 border-ink bg-mustard text-ink">
                <Icon name="phone" size={14} />
              </span>
              <div>
                <div className="text-[13px] font-extrabold leading-tight text-ink">Test customer window</div>
                <div className="text-[10px] font-medium text-ink/45">Try voice orders on this device</div>
              </div>
            </div>
            <Link
              href={`/s/${state.store.slug}`}
              target="_blank"
              className="text-[11px] font-bold text-clay underline decoration-dotted underline-offset-2 hover:text-ink"
            >
              Open customer link
            </Link>
          </div>
          <div className="min-h-0 flex-1">
            <CustomerChat
              storeSlug={state.store.slug}
              productCount={state.products.length}
              testWindow
            />
          </div>
        </aside>
      </div>

      {/* Chat drawer (<xl) */}
      {chatOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-ink/45 p-3 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Test customer window"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setChatOpen(false);
          }}
        >
          <div className="flex h-full w-full max-w-[420px] flex-col">
            <div className="mb-2 flex items-center justify-between rounded-full border-2 border-ink bg-white px-3 py-1.5 shadow-[2px_2px_0_0_var(--ink)]">
              <span className="flex items-center gap-1.5 text-[12px] font-extrabold text-ink">
                <Icon name="phone" size={13} /> Test customer window
              </span>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="grid h-6 w-6 place-items-center rounded-full border border-ink/20 text-ink/60 hover:border-ink hover:text-ink"
                aria-label="Close test customer window"
              >
                ×
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <CustomerChat
                storeSlug={state.store.slug}
                productCount={state.products.length}
                testWindow
              />
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-[60] flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full border-2 border-ink bg-mustard px-3.5 py-2 text-[12px] font-extrabold text-ink shadow-[3px_3px_0_0_var(--ink)] sm:bottom-auto sm:left-auto sm:right-4 sm:top-4 sm:translate-x-0">
          <Icon name="receipt" size={15} />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  icon,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  icon: IconName;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border-2 border-ink/10 bg-white p-3.5 transition-colors hover:border-ink/25">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-ink/45">
          {label}
        </span>
        <span className={`grid h-8 w-8 place-items-center rounded-xl border-2 border-ink ${accent}`}>
          <Icon name={icon} size={15} />
        </span>
      </div>
      <div className="mt-1.5 text-[22px] font-extrabold leading-none tracking-tight text-ink">
        {value}
      </div>
      <div className="mt-1 text-[11px] font-medium text-ink/45">{sub}</div>
    </div>
  );
}
