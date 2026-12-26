"use client";

import { useState } from "react";
import { clientKhataParse, clientKhataReminder, clientStt, clientTts } from "@/lib/client";
import { formatMoney, khataBalances } from "@/lib/catalog";
import { LANGS, getLang } from "@/lib/language";
import { getStoreState, useStore } from "@/lib/store-client";
import type { LangCode } from "@/lib/types";
import { useRecorder } from "@/lib/use-recorder";
import { Icon } from "./icons";
import { VoicePlayer } from "./VoicePlayer";

interface EntryReply {
  text: string;
  audio?: string;
  customer?: string;
  amount?: number;
  kind?: "credit" | "payment";
  key: number;
}

interface ReminderState {
  loading?: boolean;
  text?: string;
  audio?: string;
  lang?: LangCode;
  key?: number;
  error?: string;
  autoPlay?: boolean;
}

function newId() {
  return `k_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function shortDate(ts: number) {
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function KhataPanel() {
  const { state, update } = useStore();
  const recorder = useRecorder();

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<null | "thinking" | "speaking">(null);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<EntryReply | null>(null);
  const [autoKey, setAutoKey] = useState(0);
  const [reminderLang, setReminderLang] = useState<LangCode>("hi-IN");
  const [reminders, setReminders] = useState<Record<string, ReminderState>>({});

  if (!state) return null;

  const balances = khataBalances(state.khata);
  const totalOutstanding = Math.round(balances.reduce((s, b) => s + b.balance, 0) * 100) / 100;

  async function submitEntry(message: string, detectedLang: string | null) {
    const text = message.trim();
    if (!text) return;
    setError(null);
    setBusy("thinking");
    try {
      const fresh = getStoreState();
      const res = await clientKhataParse({
        message: text,
        ownerLang: fresh.store.ownerLang,
        detectedLang,
        knownCustomers: khataBalances(fresh.khata),
      });

      if (!res.confident) {
        setError(res.reply || "Naam ya amount samajh nahi aaya — phir se boliye.");
        setBusy(null);
        return;
      }

      update((s) => {
        s.khata.push({
          id: newId(),
          customer: res.customer,
          amount: res.amount,
          kind: res.kind,
          note: res.note,
          createdAt: Date.now(),
        });
        return s;
      });

      setInput("");
      setReply({
        text: res.reply,
        customer: res.customer,
        amount: res.amount,
        kind: res.kind,
        key: Date.now(),
      });

      setBusy("speaking");
      try {
        const audio = await clientTts(res.reply, fresh.store.ownerLang);
        setReply((prev) => (prev ? { ...prev, audio } : prev));
        setAutoKey((k) => k + 1);
      } catch {
        // confirmation text is already visible
      }
      setBusy(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record the khata entry.");
      setBusy(null);
    }
  }

  async function onMic() {
    if (busy) return;
    setError(null);
    if (recorder.recording) {
      const blob = await recorder.stopAndGet();
      if (!blob || blob.size === 0) return;
      setBusy("thinking");
      try {
        const stt = await clientStt(blob);
        const transcript = (stt.transcript ?? "").trim();
        if (!transcript) {
          setError("Kuch sunai nahi diya. Please try again.");
          setBusy(null);
          return;
        }
        setInput(transcript);
        await submitEntry(transcript, stt.language_code);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not transcribe the entry.");
        setBusy(null);
      }
    } else {
      await recorder.start();
    }
  }

  async function sendSample() {
    if (busy || recorder.recording) return;
    setError(null);
    setBusy("thinking");
    try {
      const res = await fetch("/demo/khata-1.mp3");
      if (!res.ok) throw new Error("Sample voice note is missing.");
      const blob = await res.blob();
      const stt = await clientStt(blob);
      const transcript = (stt.transcript ?? "").trim();
      if (!transcript) throw new Error("Could not transcribe the sample.");
      setInput(transcript);
      await submitEntry(transcript, stt.language_code);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process the sample.");
      setBusy(null);
    }
  }

  async function remind(customer: string, balance: number) {
    setReminders((prev) => ({ ...prev, [customer]: { loading: true } }));
    try {
      const fresh = getStoreState();
      const res = await clientKhataReminder({
        customer,
        amount: balance,
        balance,
        lang: reminderLang,
        storeName: fresh.store.name,
      });
      let audio: string | undefined;
      try {
        audio = await clientTts(res.message, reminderLang);
      } catch {
        audio = undefined;
      }
      setReminders((prev) => ({
        ...prev,
        [customer]: {
          text: res.message,
          audio,
          lang: reminderLang,
          key: Date.now(),
          autoPlay: true,
        },
      }));
    } catch (err) {
      setReminders((prev) => ({
        ...prev,
        [customer]: {
          error: err instanceof Error ? err.message : "Could not generate reminder.",
        },
      }));
    }
  }

  const recTime = `${String(Math.floor(recorder.seconds / 60)).padStart(2, "0")}:${String(
    recorder.seconds % 60
  ).padStart(2, "0")}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-extrabold tracking-tight text-ink">Khata · Udhaar</h2>
          <p className="text-[12px] text-ink/50">
            Bolo “Ramesh ko 500 udhaar likh do” — ledger update, confirmation spoken back.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-bold uppercase tracking-wide text-ink/45">
            Reminder in
          </label>
          <select
            value={reminderLang}
            onChange={(e) => setReminderLang(e.target.value as LangCode)}
            className="rounded-full border-2 border-ink/15 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink outline-none focus:border-ink"
            aria-label="Reminder language"
          >
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.native} · {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-2xl border-2 border-ink bg-white p-3.5 shadow-[4px_4px_0_0_var(--ink)] sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-[#DFF1E7] text-forest">
              <Icon name="wallet" size={16} />
            </span>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wide text-ink/45">
                Total udhaar outstanding
              </div>
              <div className="text-[20px] font-extrabold leading-tight tracking-tight text-ink">
                {formatMoney(totalOutstanding)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={sendSample}
            disabled={!!busy || recorder.recording}
            className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-3 py-1.5 text-[11.5px] font-semibold text-ink/70 transition-colors hover:border-saffron hover:bg-white disabled:opacity-40"
          >
            🎙 Sample: “Ramesh ko 500 udhaar”
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (busy || recorder.recording) return;
            submitEntry(input, null);
          }}
          className="mt-3 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={onMic}
            disabled={!!busy}
            aria-label={recorder.recording ? "Stop and save entry" : "Dictate a khata entry"}
            className={[
              "grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-ink transition-all",
              recorder.recording ? "animate-pulse bg-clay text-paper" : "bg-mustard text-ink hover:bg-[#f6cd67]",
              busy ? "cursor-not-allowed opacity-50" : "",
            ].join(" ")}
            style={{ boxShadow: "2px 2px 0 0 var(--ink)" }}
          >
            <Icon name={recorder.recording ? "stop" : "mic"} size={18} />
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!!busy || recorder.recording}
            placeholder={
              recorder.recording
                ? `Recording… ${recTime} — tap stop`
                : busy
                ? "Sarvam 105B khata likh raha hai…"
                : 'e.g. "Sunita ne 200 rupaye diye" ya "Ramesh ko 500 udhaar"'
            }
            className="h-10 min-w-0 flex-1 rounded-full border-2 border-ink/15 bg-cream px-4 text-[13px] font-medium text-ink outline-none transition-colors placeholder:text-ink/35 focus:border-ink disabled:opacity-60"
            aria-label="Khata entry"
          />
          <button
            type="submit"
            disabled={!!busy || recorder.recording || !input.trim()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 text-[12.5px] font-bold text-paper transition-colors hover:bg-forest disabled:cursor-not-allowed disabled:opacity-35"
          >
            Record <Icon name="arrow" size={14} />
          </button>
        </form>

        {(recorder.error || error) && (
          <div className="mt-2 flex items-start justify-between gap-2 rounded-xl border border-clay/30 bg-[#FBEADF] px-3 py-2 text-[12px] text-clay">
            <span>{recorder.error || error}</span>
            <button
              type="button"
              className="font-bold"
              onClick={() => {
                setError(null);
                recorder.resetError();
              }}
            >
              ×
            </button>
          </div>
        )}

        {reply && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest/20 bg-[#EEF5EF] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink">
              <Icon name="check" size={15} className="shrink-0 text-forest" />
              <span className="min-w-0">{reply.text}</span>
            </div>
            {reply.audio && (
              <VoicePlayer
                src={reply.audio}
                compact
                label="Confirmation"
                autoPlayKey={autoKey}
              />
            )}
          </div>
        )}
      </div>

      {balances.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-ink/15 bg-white/60 p-8 text-center text-[13px] text-ink/55">
          Sab khata clear hai — no pending udhaar.
        </div>
      )}

      <div className="grid gap-3">
        {balances.map(({ customer, balance }) => {
          const entries = state.khata
            .filter((e) => e.customer === customer)
            .sort((a, b) => b.createdAt - a.createdAt);
          const rem = reminders[customer];
          const initial = customer
            .split(" ")
            .map((w) => w[0])
            .slice(0, 2)
            .join("")
            .toUpperCase();
          return (
            <article
              key={customer}
              className="rounded-2xl border-2 border-ink/10 bg-white p-4 transition-colors hover:border-ink/25"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-[#FDF1CC] text-[13px] font-extrabold text-ink">
                    {initial}
                  </span>
                  <div>
                    <div className="text-[14px] font-bold text-ink">{customer}</div>
                    <div className="text-[11px] text-ink/45">
                      {entries.length} {entries.length === 1 ? "entry" : "entries"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-ink/40">
                      Baaki
                    </div>
                    <div className="text-[19px] font-extrabold leading-tight text-clay">
                      {formatMoney(balance)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => remind(customer, balance)}
                    disabled={rem?.loading}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-3 py-1.5 text-[11.5px] font-extrabold text-ink transition-all hover:bg-[#f6cd67] disabled:opacity-50"
                    style={{ boxShadow: "2px 2px 0 0 var(--ink)" }}
                  >
                    <Icon name="volume" size={13} />
                    {rem?.loading ? "Bana rahe hain…" : "Voice reminder"}
                  </button>
                </div>
              </div>

              <ul className="mt-3 space-y-1.5">
                {entries.slice(0, 4).map((e) => (
                  <li
                    key={e.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-cream/70 px-2.5 py-1.5 text-[12px]"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-ink/65">
                      <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-ink/35">
                        {shortDate(e.createdAt)}
                      </span>
                      <span className="truncate">{e.note || (e.kind === "credit" ? "Udhaar" : "Payment")}</span>
                    </span>
                    <span
                      className={[
                        "shrink-0 font-extrabold",
                        e.kind === "credit" ? "text-clay" : "text-forest",
                      ].join(" ")}
                    >
                      {e.kind === "credit" ? "+" : "−"}
                      {formatMoney(e.amount)}
                    </span>
                  </li>
                ))}
              </ul>

              {rem && (rem.text || rem.error) && (
                <div className="mt-3 rounded-xl border border-forest/20 bg-[#EEF5EF] p-3">
                  {rem.error ? (
                    <p className="text-[12px] font-semibold text-clay">{rem.error}</p>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[12.5px] font-medium leading-relaxed text-ink">
                          {rem.text}
                        </p>
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(rem.text ?? "")}
                          className="shrink-0 rounded-md border border-ink/15 bg-white p-1.5 text-ink/60 hover:border-ink/40 hover:text-ink"
                          aria-label="Copy reminder text"
                        >
                          <Icon name="copy" size={13} />
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {rem.audio && rem.lang && (
                          <VoicePlayer
                            src={rem.audio}
                            compact
                            label="Reminder"
                            autoPlayKey={rem.autoPlay ? rem.key : undefined}
                          />
                        )}
                        <span className="text-[10.5px] font-semibold uppercase tracking-wide text-ink/35">
                          {rem.lang ? getLang(rem.lang).label : ""} · Bulbul voice note
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
