"use client";

import { useEffect, useRef, useState } from "react";
import {
  blobToDataUrl,
  clientChatReset,
  clientChatSession,
  clientChatTurn,
  clientStt,
  clientTts,
} from "@/lib/client";
import { formatMoney, qtyLabel } from "@/lib/catalog";
import { LANGS, getLang, isSupportedLang } from "@/lib/language";
import type { ChatMessage, LangCode, Order, OrderStatus } from "@/lib/types";
import { useRecorder } from "@/lib/use-recorder";
import { Icon } from "./icons";
import { VoicePlayer } from "./VoicePlayer";

const SAMPLE_NOTES = [
  { id: "order1", label: "आटा + दूध", hint: "Order with an ambiguous item (Hindi)", src: "/demo/order-1.mp3" },
  { id: "order2", label: "1 लीटर वाला", hint: "Answer the clarification", src: "/demo/order-2.mp3" },
  { id: "order3", label: "हाँ, भेज दो", hint: "Confirm the order", src: "/demo/order-3.mp3" },
  { id: "tamil", label: "தமிழ் order", hint: "Order in Tamil, dashboard stays Hindi", src: "/demo/order-tamil.mp3" },
];

type BusyState = null | "transcribing" | "thinking" | "speaking";

const STATUS_LABEL: Record<OrderStatus, string> = {
  confirmed: "Confirmed",
  packing: "Packing",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

function newId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function friendlyError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
}

export function CustomerChat({
  storeSlug,
  productCount,
  testWindow = false,
}: {
  storeSlug: string;
  productCount?: number;
  testWindow?: boolean;
}) {
  const recorder = useRecorder();

  const [sessionReady, setSessionReady] = useState(false);
  const [sessionProductCount, setSessionProductCount] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [shopName, setShopName] = useState("Shopline shop");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customerLang, setCustomerLang] = useState<LangCode>("hi-IN");
  const [busy, setBusy] = useState<BusyState>(null);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [autoPlayId, setAutoPlayId] = useState<string>("");

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    clientChatSession(storeSlug)
      .then((session) => {
        if (cancelled) return;
        setShopName(session.store.name);
        setMessages(session.messages);
        setOrders(session.orders);
        setSessionProductCount(
          typeof session.productCount === "number" ? session.productCount : null
        );
        setSuggestions(session.suggestions ?? []);
        setCustomerLang(session.customerLang ?? "hi-IN");
        setSessionReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(friendlyError(err));
        setSessionReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, busy, suggestions.length]);

  async function processTurn(
    transcript: string,
    detectedLang: string | null,
    optimisticCustomerMessage: ChatMessage,
    kind: "text" | "voice"
  ) {
    setBusy("thinking");
    try {
      const res = await clientChatTurn({
        store: storeSlug,
        message: transcript,
        detectedLang,
        kind,
        customerLang,
      });

      // Reconcile the optimistic customer message with the persisted one, keeping
      // any local audio data URL for instant playback.
      setMessages((prev) =>
        prev.map((m) =>
          m.id === optimisticCustomerMessage.id
            ? { ...res.customerMessage, audio: optimisticCustomerMessage.audio }
            : m
        )
      );
      if (res.order) {
        setOrders((prev) => [...prev.filter((o) => o.id !== res.order!.id), res.order!]);
        window.dispatchEvent(new CustomEvent("shopline:refresh"));
      }
      setCustomerLang(res.customerLang);
      setSuggestions(res.turn.suggestions ?? []);

      const shopMessage: ChatMessage = { ...res.shopMessage };
      setMessages((prev) => {
        const next = [...prev, shopMessage];
        if (res.orderCardMessage) next.push(res.orderCardMessage);
        return next;
      });

      // Speak the reply with Bulbul.
      setBusy("speaking");
      try {
        const audio = await clientTts(res.turn.reply, res.turn.replyLang, storeSlug);
        setMessages((prev) => prev.map((m) => (m.id === shopMessage.id ? { ...m, audio } : m)));
        setAutoPlayId(shopMessage.id);
      } catch {
        // Reply text is already visible; voice failure should not block the chat.
      }
      setBusy(null);
    } catch (err) {
      setError(friendlyError(err));
      setBusy(null);
    }
  }

  async function processAudioBlob(blob: Blob, dataUrlHint?: string) {
    if (catalogEmpty) return;
    try {
      setBusy("transcribing");
      setError(null);
      const dataUrl = dataUrlHint ?? (await blobToDataUrl(blob));
      const stt = await clientStt(blob, undefined, storeSlug);
      const transcript = (stt.transcript ?? "").trim();
      if (!transcript) {
        setError("Kuch sunai nahi diya — please phir se boliye ya neeche likhiye.");
        setBusy(null);
        return;
      }
      const detected = stt.language_code;
      const detectedSupported = isSupportedLang(detected);
      const langForMsg: LangCode = detectedSupported ? detected : customerLang;
      const customerMessage: ChatMessage = {
        id: newId("tmp"),
        role: "customer",
        kind: "voice",
        text: transcript,
        audio: dataUrl,
        lang: langForMsg,
        ts: 0,
      };
      setMessages((prev) => [...prev, customerMessage]);
      if (detectedSupported) setCustomerLang(detected);
      await processTurn(transcript, detectedSupported ? detected : null, customerMessage, "voice");
    } catch (err) {
      setError(friendlyError(err));
      setBusy(null);
    }
  }

  async function sendText(raw: string) {
    const text = raw.trim();
    if (!text || busy || recorder.recording || catalogEmpty) return;
    setError(null);
    setInput("");
    setSuggestions([]);

    const customerMessage: ChatMessage = {
      id: newId("tmp"),
      role: "customer",
      kind: "text",
      text,
      lang: customerLang,
      ts: 0,
    };
    setMessages((prev) => [...prev, customerMessage]);
    await processTurn(text, null, customerMessage, "text");
  }

  async function handleSample(sample: (typeof SAMPLE_NOTES)[number]) {
    if (busy || recorder.recording) return;
    setError(null);
    setBusy("transcribing");
    try {
      const res = await fetch(sample.src);
      if (!res.ok) throw new Error("Sample voice note is missing.");
      const blob = await res.blob();
      const dataUrl = await blobToDataUrl(blob);
      await processAudioBlob(blob, dataUrl);
    } catch (err) {
      setError(friendlyError(err));
      setBusy(null);
    }
  }

  async function onMicClick() {
    if (busy || catalogEmpty) return;
    setError(null);
    if (recorder.recording) {
      const blob = await recorder.stopAndGet();
      if (!blob || blob.size === 0) return;
      await processAudioBlob(blob);
    } else {
      const ok = await recorder.start();
      if (!ok) setError(recorder.error ?? "Could not start recording.");
    }
  }

  function resetChat() {
    recorder.cancel();
    setBusy(null);
    setError(null);
    setSuggestions([]);
    setMessages([]);
    setOrders([]);
    void clientChatReset(storeSlug).catch(() => undefined);
  }

  if (!sessionReady) {
    return (
      <div className="flex h-full items-center justify-center rounded-[28px] border-2 border-ink bg-cream text-sm text-ink/60">
        Loading shopline…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 rounded-[28px] border-2 border-ink bg-cream p-6 text-center">
        <p className="text-[13px] font-bold text-ink">{loadError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-full border-2 border-ink bg-mustard px-4 py-1.5 text-[12px] font-extrabold text-ink shadow-[2px_2px_0_0_var(--ink)]"
        >
          Try again
        </button>
      </div>
    );
  }

  const chatLang = customerLang;
  const effectiveProductCount = productCount ?? sessionProductCount;
  const catalogEmpty = storeSlug !== "demo" && effectiveProductCount === 0;
  const recTime = `${String(Math.floor(recorder.seconds / 60)).padStart(2, "0")}:${String(
    recorder.seconds % 60
  ).padStart(2, "0")}`;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[28px] border-2 border-ink bg-[#F6F1E4] shadow-[6px_6px_0_0_var(--ink)]">
      {/* Header */}
      <div className="relative shrink-0 bg-forest px-4 pb-3 pt-3.5 text-paper">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-full border-2 border-paper/30 bg-mustard text-ink">
            <Icon name="shop" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-bold leading-tight">{shopName}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-mint">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-mint" />
              Voice ordering · replies in your language
            </div>
          </div>
          <button
            type="button"
            onClick={resetChat}
            title="New conversation"
            aria-label="New conversation"
            className="grid h-8 w-8 place-items-center rounded-full border border-white/20 text-paper/80 transition-colors hover:bg-white/10 hover:text-paper"
          >
            <Icon name="refresh" size={15} />
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/15 px-2.5 py-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-paper/65">
            Customer language
          </span>
          <select
            value={chatLang}
            onChange={(e) => setCustomerLang(e.target.value as LangCode)}
            className="rounded-lg border border-white/20 bg-forest px-2 py-1 text-[12px] font-semibold text-paper outline-none focus:border-mustard"
            aria-label="Customer language"
          >
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.native} · {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4 [scrollbar-width:thin]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgba(21,32,25,0.06) 1px, transparent 0)",
          backgroundSize: "14px 14px",
        }}
      >
        {messages.length === 0 && (
          <div className="px-2 pt-2 text-center">
            {catalogEmpty ? (
              <>
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border-2 border-ink bg-mustard text-ink shadow-[3px_3px_0_var(--ink)]">
                  <Icon name="box" size={22} />
                </div>
                <p className="mt-3 text-[15px] font-bold text-ink">
                  {testWindow ? "No products added yet" : "This shop is still setting up"}
                </p>
                <p className="mx-auto mt-1.5 max-w-[290px] text-[12.5px] leading-relaxed text-ink/60">
                  {testWindow
                    ? "Add your real products in the Stock tab — manually, from a rate list, or by scanning a barcode/QR. This test window starts working right after."
                    : "Ordering will open soon. Please contact the shop directly on WhatsApp or phone."}
                </p>
              </>
            ) : (
              <>
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border-2 border-ink bg-mustard text-ink shadow-[3px_3px_0_var(--ink)]">
                  <Icon name="mic" size={22} />
                </div>
                <p className="mt-3 text-[15px] font-bold text-ink">
                  Namaste! Aap kya order karna chahenge?
                </p>
                <p className="mx-auto mt-1.5 max-w-[280px] text-[12.5px] leading-relaxed text-ink/60">
                  Record a voice note in Hindi, English, Hinglish or Tamil — or type below. Shopline
                  understands, asks questions, and places the order.
                </p>
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white/70 px-2.5 py-1 text-[10.5px] font-semibold text-ink/55">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-saffron" />
                  Saaras hears · 105B understands · Bulbul speaks
                </div>
              </>
            )}
          </div>
        )}

        {messages.map((m) => (
          <ChatBubble
            key={m.id}
            message={m}
            order={resolveOrder(orders, m.orderId)}
            autoPlayId={autoPlayId}
          />
        ))}

        {busy === "thinking" && (
          <div className="flex items-end gap-2">
            <div className="grid h-7 w-7 place-items-center rounded-full bg-forest text-paper">
              <Icon name="shop" size={14} />
            </div>
            <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-ink/10 bg-white px-3 py-2.5 text-[12px] font-medium text-ink/55 shadow-sm">
              <span className="typing-dot" />
              <span className="typing-dot" style={{ animationDelay: "0.15s" }} />
              <span className="typing-dot" style={{ animationDelay: "0.3s" }} />
              <span className="ml-1">Sarvam 105B samajh raha hai…</span>
            </div>
          </div>
        )}
        {busy === "speaking" && (
          <div className="px-1 text-center text-[11px] font-semibold uppercase tracking-wide text-ink/40">
            Bulbul bol raha hai…
          </div>
        )}
      </div>

      {/* Error banner */}
      {(error || recorder.error) && (
        <div className="mx-3 mb-1 flex items-start gap-2 rounded-xl border border-clay/30 bg-[#FBEADF] px-3 py-2 text-[12px] leading-snug text-clay">
          <Icon name="x" size={14} className="mt-0.5 shrink-0" />
          <span className="flex-1">{error || recorder.error}</span>
          <button
            type="button"
            onClick={() => {
              setError(null);
              recorder.resetError();
            }}
            className="font-bold"
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {/* Quick replies */}
      {suggestions.length > 0 && !busy && !recorder.recording && !catalogEmpty && (
        <div className="shrink-0 px-3 pb-1">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-ink/40">
            Quick reply
          </div>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => sendText(s)}
                className="rounded-full border-2 border-ink bg-white px-3 py-1.5 text-[12px] font-bold text-ink shadow-[2px_2px_0_var(--ink)] transition-all hover:bg-mustard active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sample voice notes (demo store only) */}
      {storeSlug === "demo" && (
        <div className="shrink-0 px-3 pb-2 pt-1">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink/40">
            <Icon name="sparkle" size={11} />
            Try a sample voice note
          </div>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {SAMPLE_NOTES.map((s) => (
              <button
                key={s.id}
                type="button"
                title={s.hint}
                disabled={!!busy || recorder.recording}
                onClick={() => handleSample(s)}
                className="shrink-0 rounded-full border border-ink/15 bg-white/80 px-2.5 py-1 text-[11.5px] font-semibold text-ink/75 transition-colors hover:border-saffron hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                🎙 {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Recording banner */}
      {recorder.recording && (
        <div className="mx-3 mb-2 flex items-center justify-between rounded-xl border-2 border-clay bg-[#FBEADF] px-3 py-2">
          <span className="flex items-center gap-2 text-[12.5px] font-bold text-clay">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-clay" />
            Recording… {recTime}
          </span>
          <button
            type="button"
            onClick={onMicClick}
            className="rounded-full bg-clay px-3 py-1 text-[11.5px] font-bold text-paper"
          >
            Stop &amp; send
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendText(input);
        }}
        className="shrink-0 border-t border-ink/10 bg-white/70 px-3 py-2.5 backdrop-blur"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMicClick}
            disabled={!!busy || catalogEmpty}
            aria-label={recorder.recording ? "Stop recording and send" : "Record a voice note"}
            className={[
              "grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-ink transition-all",
              recorder.recording
                ? "animate-pulse bg-clay text-paper"
                : "bg-mustard text-ink hover:bg-[#f6cd67]",
              busy || catalogEmpty
                ? "cursor-not-allowed opacity-50"
                : "active:translate-x-[1px] active:translate-y-[1px]",
            ].join(" ")}
            style={{ boxShadow: "2px 2px 0 0 var(--ink)" }}
          >
            <Icon name={recorder.recording ? "stop" : "mic"} size={19} />
          </button>

          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!!busy || recorder.recording || catalogEmpty}
            placeholder={
              catalogEmpty
                ? testWindow
                  ? "Add products in Stock first…"
                  : "Shop is setting up its catalog…"
                : busy === "transcribing"
                ? "Saaras sun raha hai…"
                : recorder.recording
                ? "Recording… tap stop to send"
                : busy === "thinking"
                ? "Sarvam 105B soch raha hai…"
                : "Ya order likhiye… e.g. 2 kg atta aur doodh"
            }
            className="h-11 min-w-0 flex-1 rounded-full border-2 border-ink/15 bg-cream px-4 text-[13px] font-medium text-ink outline-none transition-colors placeholder:text-ink/35 focus:border-ink disabled:opacity-60"
            aria-label="Type your order"
          />

          <button
            type="submit"
            disabled={!!busy || recorder.recording || catalogEmpty || !input.trim()}
            aria-label="Send message"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-ink bg-ink text-paper transition-all hover:bg-forest disabled:cursor-not-allowed disabled:opacity-35 active:translate-x-[1px] active:translate-y-[1px]"
            style={{ boxShadow: "2px 2px 0 0 var(--saffron)" }}
          >
            <Icon name="send" size={17} />
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] font-medium text-ink/35">
          <span className="inline-flex items-center gap-1">
            <Icon name="prism" size={10} /> Sarvam Prism gates confirmations
          </span>
          <span>
            {catalogEmpty ? "Catalog empty" : busy ? "Working…" : "Voice-first · 11 languages"}
          </span>
        </div>
      </form>
    </div>
  );
}

function resolveOrder(orders: Order[], orderId?: string): Order | undefined {
  if (!orderId) return undefined;
  return orders.find((o) => o.id === orderId);
}

function ChatBubble({
  message,
  order,
  autoPlayId,
}: {
  message: ChatMessage;
  order?: Order;
  autoPlayId: string;
}) {
  if (message.kind === "order_card" && order) {
    return (
      <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-md border-2 border-ink bg-white p-3 shadow-[3px_3px_0_var(--ink)]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-wide text-forest">
            <Icon name="check" size={13} /> Order placed
          </span>
          <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-paper">
            {order.code}
          </span>
        </div>
        <ul className="mt-2 space-y-1">
          {order.items.map((i) => (
            <li key={i.productId} className="flex items-center justify-between gap-3 text-[12px] text-ink/75">
              <span className="min-w-0 truncate">
                {i.name} <span className="text-ink/40">× {qtyLabel(i.qty, i.unit)}</span>
              </span>
              <span className="shrink-0 font-bold text-ink">{formatMoney(i.total)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-center justify-between border-t border-dashed border-ink/15 pt-2">
          <span className="text-[11px] font-bold uppercase tracking-wide text-ink/45">Total</span>
          <span className="text-[15px] font-extrabold text-ink">{formatMoney(order.total)}</span>
        </div>
        <div className="mt-2 text-[10.5px] font-semibold text-ink/45">
          Sent to shopkeeper&apos;s dashboard · status: {STATUS_LABEL[order.status]}
        </div>
      </div>
    );
  }

  const isCustomer = message.role === "customer";
  const langMeta = message.lang ? getLang(message.lang) : null;

  return (
    <div className={`flex items-end gap-2 ${isCustomer ? "justify-end" : "justify-start"}`}>
      {!isCustomer && (
        <div className="mb-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-forest text-paper">
          <Icon name="shop" size={14} />
        </div>
      )}
      <div
        className={[
          "max-w-[84%] rounded-2xl border px-3 py-2 text-[13px] leading-relaxed shadow-sm",
          isCustomer
            ? "rounded-br-md border-ink bg-forest text-paper"
            : "rounded-bl-md border-ink/10 bg-white text-ink",
        ].join(" ")}
      >
        {message.kind === "voice" && isCustomer && (
          <div className="mb-1.5">
            {message.audio ? (
              <VoicePlayer src={message.audio} tone="dark" compact />
            ) : (
              <span className="text-[11px] font-semibold opacity-70">Voice note</span>
            )}
          </div>
        )}

        <p className={message.kind === "voice" && isCustomer ? "italic text-paper/90" : ""}>
          {message.text}
        </p>

        {!isCustomer && message.audio && (
          <div className="mt-2">
            <VoicePlayer
              src={message.audio}
              tone="light"
              compact
              label="Shopline reply"
              autoPlayKey={autoPlayId === message.id ? message.id : undefined}
            />
          </div>
        )}

        <div
          className={[
            "mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold",
            isCustomer ? "text-paper/55" : "text-ink/40",
          ].join(" ")}
        >
          {langMeta && <span>{langMeta.label}</span>}
          {!isCustomer && message.prism?.available && (
            <span className="inline-flex items-center gap-1">
              <Icon name="prism" size={10} />
              Prism · {message.prism.intent ?? "?"}{" "}
              {typeof message.prism.isConfirmation === "number"
                ? `· confirm ${message.prism.isConfirmation.toFixed(2)}`
                : ""}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
