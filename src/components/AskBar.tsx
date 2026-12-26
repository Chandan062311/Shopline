"use client";

import { useState } from "react";
import { clientAskStore, clientStt, clientTts } from "@/lib/client";
import { getStoreState } from "@/lib/store-client";
import { useRecorder } from "@/lib/use-recorder";
import { Icon } from "./icons";
import { VoicePlayer } from "./VoicePlayer";

interface AnswerState {
  text: string;
  lang: string;
  audio?: string;
  translatedQuestion?: string;
  key: number;
}

export function AskBar() {
  const recorder = useRecorder();
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState<null | "thinking" | "speaking">(null);
  const [answer, setAnswer] = useState<AnswerState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autoKey, setAutoKey] = useState(0);

  async function ask(text: string, detectedLang: string | null) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setError(null);
    setBusy("thinking");
    try {
      const fresh = getStoreState();
      const result = await clientAskStore({
        question: trimmed,
        detectedLang,
        state: {
          store: fresh.store,
          products: fresh.products,
          orders: fresh.orders,
          khata: fresh.khata,
        },
      });
      setAnswer({
        text: result.answer,
        lang: result.replyLang,
        translatedQuestion: result.translatedQuestion,
        key: Date.now(),
      });
      setBusy("speaking");
      try {
        const audio = await clientTts(result.answer, result.replyLang);
        setAnswer((prev) => (prev ? { ...prev, audio } : prev));
        setAutoKey((k) => k + 1);
      } catch {
        // text answer still shows
      }
      setBusy(null);
      setQuestion("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not ask the store.");
      setBusy(null);
    }
  }

  async function submitText(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy || recorder.recording) return;
    await ask(question, null);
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
        setQuestion(transcript);
        await ask(transcript, stt.language_code);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not transcribe the question.");
        setBusy(null);
      }
    } else {
      await recorder.start();
    }
  }

  async function askSample() {
    if (busy || recorder.recording) return;
    setError(null);
    setBusy("thinking");
    try {
      const res = await fetch("/demo/ask-1.mp3");
      if (!res.ok) throw new Error("Sample question is missing.");
      const blob = await res.blob();
      const stt = await clientStt(blob);
      const transcript = (stt.transcript ?? "").trim();
      if (!transcript) throw new Error("Could not transcribe the sample question.");
      setQuestion(transcript);
      await ask(transcript, stt.language_code);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not ask the store.");
      setBusy(null);
    }
  }

  const recTime = `${String(Math.floor(recorder.seconds / 60)).padStart(2, "0")}:${String(
    recorder.seconds % 60
  ).padStart(2, "0")}`;

  return (
    <section className="rounded-2xl border-2 border-ink bg-white p-3 shadow-[4px_4px_0_0_var(--ink)] sm:p-4">
      <div className="flex items-start flex-wrap gap-2 sm:flex-nowrap sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg border-2 border-ink bg-spark/25 text-ink">
              <Icon name="sparkle" size={15} />
            </span>
            <h2 className="text-[15px] font-extrabold tracking-tight text-ink">Ask your store</h2>
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-ink/55 sm:ml-9">
            Bolkar poochhiye — orders, udhaar, stock. Saaras sunta hai, 105B jawab deta hai, Bulbul bolta hai.
          </p>
        </div>
        <button
          type="button"
          onClick={askSample}
          disabled={!!busy || recorder.recording}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-3 py-1.5 text-[11.5px] font-semibold text-ink/70 transition-colors hover:border-saffron hover:bg-white disabled:opacity-40"
        >
          🎙 Sample question
        </button>
      </div>

      <form onSubmit={submitText} className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onMic}
          disabled={!!busy}
          aria-label={recorder.recording ? "Stop and ask" : "Ask by voice"}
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
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={!!busy || recorder.recording}
          placeholder={
            recorder.recording
              ? `Recording… ${recTime} — tap stop`
              : busy
              ? "Sarvam 105B dhoond raha hai…"
              : 'e.g. "Aaj kitne order aaye? Ramesh ka udhaar kitna hai?"'
          }
          className="h-10 min-w-0 flex-1 rounded-full border-2 border-ink/15 bg-cream px-4 text-[13px] font-medium text-ink outline-none transition-colors placeholder:text-ink/35 focus:border-ink disabled:opacity-60"
          aria-label="Ask your store a question"
        />

        <button
          type="submit"
          disabled={!!busy || recorder.recording || !question.trim()}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 text-[12.5px] font-bold text-paper transition-colors hover:bg-forest disabled:cursor-not-allowed disabled:opacity-35"
        >
          Ask <Icon name="arrow" size={14} />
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
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}

      {busy === "thinking" && !answer && (
        <div className="mt-3 flex items-center gap-2 text-[12px] font-semibold text-ink/50">
          <span className="typing-dot" />
          <span className="typing-dot" style={{ animationDelay: "0.15s" }} />
          <span className="typing-dot" style={{ animationDelay: "0.3s" }} />
          Sarvam 105B your store data padh raha hai…
        </div>
      )}

      {answer && (
        <div
          key={answer.key}
          className="mt-3 rounded-2xl border border-forest/20 bg-[#EEF5EF] p-3.5"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-forest text-paper">
              <Icon name="shop" size={14} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold leading-relaxed text-ink">{answer.text}</p>
              {answer.translatedQuestion && (
                <p className="mt-1 text-[11px] italic text-ink/45">
                  Translated question: “{answer.translatedQuestion}”
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {answer.audio && (
                  <VoicePlayer
                    src={answer.audio}
                    compact
                    label="Answer"
                    autoPlayKey={autoKey}
                  />
                )}
                {busy === "speaking" && (
                  <span className="text-[11px] font-semibold text-ink/40">Bulbul bol raha hai…</span>
                )}
                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-ink/35">
                  Saaras → 105B → Bulbul
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
