"use client";

import { useState } from "react";
import {
  clientKhataReminder,
  clientRunAgent,
  clientTts,
  clientUpdateOrderStatus,
} from "@/lib/client";
import { useStoreData } from "@/lib/store-context";
import type { AgentAction, AgentRunResult } from "@/lib/store-types";
import type { OrderStatus } from "@/lib/types";
import { Icon } from "./icons";
import { VoicePlayer } from "./VoicePlayer";

const TASKS: {
  task: "daily_brief" | "order_triage" | "khata_followup" | "restock_plan";
  title: string;
  desc: string;
  icon: "sparkle" | "receipt" | "wallet" | "truck";
  tint: string;
}[] = [
  {
    task: "daily_brief",
    title: "Daily shop brief",
    desc: "Reads today's orders, stock, expiry and udhaar — tells you what needs attention first.",
    icon: "sparkle",
    tint: "bg-[#FDF1CC]",
  },
  {
    task: "order_triage",
    title: "Order triage",
    desc: "Prioritises pending orders and prepares the next status step for each.",
    icon: "receipt",
    tint: "bg-[#DFF1E7]",
  },
  {
    task: "khata_followup",
    title: "Khata recovery",
    desc: "Finds pending udhaar and drafts polite reminders in your shop language.",
    icon: "wallet",
    tint: "bg-[#FCE7D5]",
  },
  {
    task: "restock_plan",
    title: "Restock planner",
    desc: "Turns low-stock items into a supplier order draft, translated for the supplier.",
    icon: "truck",
    tint: "bg-[#E7E9FA]",
  },
];

interface ActionExtra {
  reminder?: string;
  audio?: string;
  applied?: boolean;
  busy?: boolean;
  error?: string;
}

const STATUS_LABEL: Record<OrderStatus, string> = {
  confirmed: "Start packing",
  packing: "Send for delivery",
  out_for_delivery: "Mark delivered",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

function actionKey(idx: number) {
  return `action_${idx}`;
}

export function AgentsPanel() {
  const { data: state, refresh } = useStoreData();
  const [busyTask, setBusyTask] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AgentRunResult | null>(null);
  const [extras, setExtras] = useState<Record<string, ActionExtra>>({});
  const [customPrompt, setCustomPrompt] = useState("");
  const [summaryAudio, setSummaryAudio] = useState<string | null>(null);
  const [audioBusy, setAudioBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  if (!state) return null;
  const storeSlug = state.store.slug;
  const ownerLang = state.store.ownerLang;

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800);
    } catch {
      setError("Clipboard is blocked here — select and copy manually.");
    }
  }

  async function run(task: string, prompt?: string) {
    if (busyTask) return;
    setError(null);
    setSummaryAudio(null);
    setExtras({});
    setBusyTask(task);
    try {
      const res = await clientRunAgent({ task, prompt });
      setResult(res);
      if (task === "custom") setCustomPrompt("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The agent could not finish this task.");
    } finally {
      setBusyTask(null);
    }
  }

  async function speakSummary() {
    if (!result || audioBusy) return;
    setAudioBusy(true);
    setError(null);
    try {
      const audio = await clientTts(result.summary, result.replyLang, storeSlug);
      setSummaryAudio(audio);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate speech.");
    } finally {
      setAudioBusy(false);
    }
  }

  async function applyOrderAction(idx: number, action: AgentAction) {
    if (!action.orderId || !action.nextStatus) return;
    const key = actionKey(idx);
    setExtras((prev) => ({ ...prev, [key]: { ...prev[key], busy: true, error: undefined } }));
    try {
      await clientUpdateOrderStatus(action.orderId, action.nextStatus);
      await refresh();
      window.dispatchEvent(new CustomEvent("shopline:refresh"));
      setExtras((prev) => ({ ...prev, [key]: { ...prev[key], busy: false, applied: true } }));
    } catch (err) {
      setExtras((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          busy: false,
          error: err instanceof Error ? err.message : "Could not update the order.",
        },
      }));
    }
  }

  async function draftReminder(idx: number, action: AgentAction) {
    if (!action.customer || !action.amount) return;
    const key = actionKey(idx);
    setExtras((prev) => ({ ...prev, [key]: { ...prev[key], busy: true, error: undefined } }));
    try {
      const res = await clientKhataReminder({
        customer: action.customer,
        amount: action.amount,
        balance: action.amount,
        lang: ownerLang,
      });
      setExtras((prev) => ({
        ...prev,
        [key]: { ...prev[key], busy: false, reminder: res.message },
      }));
    } catch (err) {
      setExtras((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          busy: false,
          error: err instanceof Error ? err.message : "Could not draft the reminder.",
        },
      }));
    }
  }

  async function speakReminder(idx: number, text: string) {
    const key = actionKey(idx);
    setExtras((prev) => ({ ...prev, [key]: { ...prev[key], busy: true, error: undefined } }));
    try {
      const audio = await clientTts(text, ownerLang, storeSlug, { useVoiceClone: true });
      setExtras((prev) => ({ ...prev, [key]: { ...prev[key], busy: false, audio } }));
    } catch (err) {
      setExtras((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          busy: false,
          error: err instanceof Error ? err.message : "Could not generate voice reminder.",
        },
      }));
    }
  }

  function downloadCoworkBrief() {
    if (!result) return;
    const blob = new Blob([result.coworkBrief], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shopline-cowork-brief-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const stepsRunning: Record<string, string> = {
    daily_brief: "Reading orders, stock, expiry and udhaar…",
    order_triage: "Reading pending orders and planning fulfilment…",
    khata_followup: "Checking udhaar and drafting reminders…",
    restock_plan: "Checking low stock and drafting supplier order…",
    custom: "Reading your shop and answering…",
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-clay">
            Shopline agents · Cowork-style teammates
          </p>
          <h2 className="mt-0.5 text-[17px] font-extrabold tracking-tight text-ink">
            Let an agent do the shop rounds
          </h2>
          <p className="text-[12px] text-ink/50">
            Agents read live store data, plan step by step and prepare actions for your approval.
            Nothing is changed or sent until you tap approve.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink/55">
          <Icon name="sparkle" size={12} /> Sarvam 105B · live data
        </span>
      </div>

      {error && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-clay/30 bg-[#FBEADF] px-3 py-2 text-[12px] text-clay">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {TASKS.map((t) => (
          <button
            key={t.task}
            type="button"
            disabled={busyTask !== null}
            onClick={() => void run(t.task)}
            className="rounded-2xl border-2 border-ink/10 bg-white p-3.5 text-left transition-colors hover:border-ink disabled:opacity-50"
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`grid h-9 w-9 place-items-center rounded-xl border-2 border-ink ${t.tint} text-ink`}>
                <Icon name={t.icon} size={17} />
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-ink/35">
                Run
              </span>
            </div>
            <div className="mt-2 text-[13.5px] font-extrabold text-ink">{t.title}</div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-ink/55">{t.desc}</p>
            {busyTask === t.task && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-clay">
                <span className="typing-dot" />
                <span className="typing-dot" style={{ animationDelay: "0.15s" }} />
                <span className="typing-dot" style={{ animationDelay: "0.3s" }} />
                Working…
              </div>
            )}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!customPrompt.trim()) return;
          void run("custom", customPrompt.trim());
        }}
        className="flex items-center gap-2 rounded-2xl border-2 border-ink bg-white p-2.5 shadow-[3px_3px_0_0_var(--ink)]"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-ink bg-mustard text-ink">
          <Icon name="sparkle" size={17} />
        </span>
        <input
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          disabled={busyTask !== null}
          placeholder='Ask your agent… e.g. "Aaj sabse pehle kya karun?"'
          className="h-10 min-w-0 flex-1 rounded-full border-2 border-ink/15 bg-cream px-3.5 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink disabled:opacity-60"
          aria-label="Ask your shop agent"
        />
        <button
          type="submit"
          disabled={busyTask !== null || !customPrompt.trim()}
          className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 text-[12.5px] font-extrabold text-paper transition-colors hover:bg-forest disabled:opacity-40"
        >
          Ask <Icon name="arrow" size={14} />
        </button>
      </form>

      {busyTask && !result && (
        <div className="rounded-2xl border-2 border-ink bg-[#FDF1CC] p-4 shadow-[4px_4px_0_0_var(--ink)]">
          <div className="flex items-center gap-2 text-[13px] font-extrabold text-ink">
            <span className="typing-dot" />
            <span className="typing-dot" style={{ animationDelay: "0.15s" }} />
            <span className="typing-dot" style={{ animationDelay: "0.3s" }} />
            {stepsRunning[busyTask] || "Agent is working…"}
          </div>
          <p className="mt-1.5 text-[11.5px] text-ink/55">
            The agent is using your real orders, stock and khata — this usually takes a few seconds.
          </p>
        </div>
      )}

      {result && (
        <div className="space-y-3">
          {/* Summary */}
          <section className="rounded-2xl border-2 border-ink bg-white p-4 shadow-[4px_4px_0_0_var(--ink)]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-clay">
                  <Icon name="sparkle" size={11} /> Agent result
                  <span className="rounded-full border border-ink/10 bg-cream px-2 py-0.5 font-bold normal-case text-ink/50">
                    {result.task.replace(/_/g, " ")}
                  </span>
                </div>
                <h3 className="mt-1.5 text-[18px] font-extrabold leading-tight tracking-tight text-ink">
                  {result.headline}
                </h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-ink/70">{result.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => void speakSummary()}
                disabled={audioBusy}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-3 py-1.5 text-[11.5px] font-extrabold text-ink disabled:opacity-50"
              >
                <Icon name="volume" size={13} /> {audioBusy ? "Speaking…" : "Hear brief"}
              </button>
            </div>
            {summaryAudio && (
              <div className="mt-2">
                <VoicePlayer src={summaryAudio} compact label="Agent summary" autoPlayKey={1} />
              </div>
            )}
          </section>

          {/* Tool steps */}
          <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink/45">
              How the agent worked · {result.steps.length} step{result.steps.length === 1 ? "" : "s"}
            </div>
            <ol className="mt-2 space-y-2">
              {result.steps.map((s, idx) => (
                <li key={`${s.label}_${idx}`} className="flex items-start gap-2.5 rounded-xl bg-cream/60 px-3 py-2">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-forest/30 bg-[#DFF1E7] text-forest">
                    <Icon name="check" size={11} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12px] font-extrabold text-ink">{s.label}</div>
                    <div className="text-[11.5px] leading-relaxed text-ink/55">{s.detail}</div>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Actions */}
          {result.actions.length > 0 && (
            <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink/45">
                  Prepared actions · needs your approval
                </div>
                <span className="text-[10.5px] font-semibold text-ink/40">
                  Nothing is sent automatically
                </span>
              </div>
              <div className="mt-2 space-y-2.5">
                {result.actions.map((action, idx) => {
                  const key = actionKey(idx);
                  const extra = extras[key] || {};
                  return (
                    <article
                      key={`${action.type}_${idx}`}
                      className="rounded-xl border border-ink/10 bg-cream/40 p-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-extrabold text-ink">{action.title}</div>
                          {action.type !== "khata_reminder" && action.type !== "restock" && (
                            <p className="mt-0.5 text-[12px] leading-relaxed text-ink/60">{action.detail}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {action.type === "order_status" && action.orderId && action.nextStatus && (
                            <button
                              type="button"
                              disabled={!!extra.busy || extra.applied}
                              onClick={() => void applyOrderAction(idx, action)}
                              className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-3 py-1.5 text-[11.5px] font-extrabold text-paper hover:bg-forest disabled:opacity-50"
                            >
                              <Icon name={extra.applied ? "check" : "arrow"} size={12} />
                              {extra.applied
                                ? "Applied"
                                : extra.busy
                                ? "Updating…"
                                : STATUS_LABEL[action.nextStatus] || action.nextStatus}
                            </button>
                          )}
                          {action.type === "restock" && (
                            <>
                              <button
                                type="button"
                                onClick={() => void copy(action.detail, `restock_${idx}`)}
                                className="inline-flex items-center gap-1 rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[11px] font-bold text-ink/70 hover:border-ink/40"
                              >
                                <Icon name="copy" size={11} /> {copied === `restock_${idx}` ? "Copied" : "Copy draft"}
                              </button>
                              {action.translated && (
                                <button
                                  type="button"
                                  onClick={() => void copy(action.translated || "", `restockT_${idx}`)}
                                  className="inline-flex items-center gap-1 rounded-full border border-forest/25 bg-[#EEF5EF] px-2.5 py-1 text-[11px] font-bold text-forest hover:border-forest/50"
                                >
                                  <Icon name="copy" size={11} />{" "}
                                  {copied === `restockT_${idx}` ? "Copied" : "Copy translation"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void run("restock_plan")}
                                disabled={busyTask !== null}
                                className="rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[11px] font-bold text-ink/60 hover:border-ink/40 disabled:opacity-40"
                              >
                                Full restock plan
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {action.type === "restock" && (
                        <div className="mt-2 space-y-2">
                          <pre className="whitespace-pre-wrap rounded-lg border border-ink/10 bg-white px-3 py-2 font-sans text-[12px] leading-relaxed text-ink/75">
                            {action.detail}
                          </pre>
                          {action.translated && (
                            <div className="rounded-lg border border-forest/20 bg-[#EEF5EF] px-3 py-2">
                              <div className="text-[10px] font-extrabold uppercase tracking-wide text-forest/70">
                                Supplier language · Mayura / Sarvam Translate
                              </div>
                              <pre className="mt-1 whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-ink/75">
                                {action.translated}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}

                      {action.type === "khata_reminder" && (
                        <div className="mt-2">
                          {!action.reminder && !extra.reminder ? (
                            <button
                              type="button"
                              disabled={!!extra.busy}
                              onClick={() => void draftReminder(idx, action)}
                              className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-3 py-1.5 text-[11.5px] font-extrabold text-ink disabled:opacity-50"
                            >
                              {extra.busy ? "Drafting…" : "Draft reminder"}
                            </button>
                          ) : (
                            (() => {
                              const reminder = extra.reminder || action.reminder || "";
                              return (
                                <div className="rounded-lg border border-forest/20 bg-[#EEF5EF] p-2.5">
                                  <p className="text-[12.5px] leading-relaxed text-ink">{reminder}</p>
                                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => void copy(reminder, `rem_${idx}`)}
                                      className="inline-flex items-center gap-1 rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[11px] font-bold text-ink/70 hover:border-ink/40"
                                    >
                                      <Icon name="copy" size={11} /> {copied === `rem_${idx}` ? "Copied" : "Copy"}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!!extra.busy}
                                      onClick={() => void speakReminder(idx, reminder)}
                                      className="inline-flex items-center gap-1 rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[11px] font-bold text-ink/70 hover:border-ink/40 disabled:opacity-40"
                                    >
                                      <Icon name="volume" size={11} />{" "}
                                      {extra.busy ? "Generating…" : "Make voice note"}
                                    </button>
                                    {extra.audio && (
                                      <VoicePlayer src={extra.audio} compact label="Reminder" autoPlayKey={idx + 1} />
                                    )}
                                  </div>
                                </div>
                              );
                            })()
                          )}
                        </div>
                      )}

                      {action.type === "khata_reminder" && action.detail && !extra.reminder && !action.reminder && (
                        <p className="mt-1 text-[11.5px] text-ink/50">{action.detail}</p>
                      )}

                      {extra.error && (
                        <p className="mt-1.5 text-[11.5px] font-semibold text-clay">{extra.error}</p>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Cowork brief */}
          <section className="rounded-2xl border-2 border-dashed border-ink/20 bg-[#FDF1CC]/60 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-clay">
                  Cowork handoff brief
                </div>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink/55">
                  Copy this structured brief into Sarvam Indus Cowork (or your own Cowork teammate)
                  to run the same shop round externally. It includes today&apos;s live shop facts and
                  asks for approval before any action.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void copy(result.coworkBrief, "cowork")}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-white px-3 py-1.5 text-[11.5px] font-extrabold text-ink"
                >
                  <Icon name="copy" size={12} /> {copied === "cowork" ? "Copied" : "Copy brief"}
                </button>
                <button
                  type="button"
                  onClick={downloadCoworkBrief}
                  className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-white px-3 py-1.5 text-[11.5px] font-bold text-ink/70 hover:border-ink/40"
                >
                  <Icon name="doc" size={12} /> Download .md
                </button>
              </div>
            </div>
            <pre className="mt-2 max-h-[180px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-ink/10 bg-white px-3 py-2 font-sans text-[11.5px] leading-relaxed text-ink/65">
              {result.coworkBrief}
            </pre>
          </section>
        </div>
      )}

      {!result && !busyTask && (
        <div className="rounded-2xl border-2 border-dashed border-ink/20 bg-white/60 p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border-2 border-ink bg-[#FDF1CC] text-ink">
            <Icon name="sparkle" size={22} />
          </div>
          <p className="mt-3 text-[13.5px] font-extrabold text-ink">Pick a task above — or ask anything</p>
          <p className="mx-auto mt-1 max-w-[460px] text-[12px] leading-relaxed text-ink/50">
            The agent reads your live orders, stock, expiry and udhaar, shows each tool step it uses,
            and hands you prepared actions to approve.
          </p>
        </div>
      )}
    </div>
  );
}
