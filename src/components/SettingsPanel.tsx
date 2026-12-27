"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  clientCreateVoiceClone,
  clientDeleteVoiceClone,
  clientResetDemo,
  clientUpdateStore,
  clientVoiceAgentSimulate,
  clientWhatsAppCheck,
  clientWhatsAppSimulate,
} from "@/lib/client";
import { encodeWav } from "@/lib/audio-wav";
import { useRecorder } from "@/lib/use-recorder";
import { LANGS } from "@/lib/language";
import { useStoreData } from "@/lib/store-context";
import type { LangCode } from "@/lib/types";
import { Icon } from "./icons";

const WA_SAMPLES = ["2 kg atta aur doodh bhej do", "500ml wala", "haan bhej do"];
const CALL_SAMPLES = ["1 kg cheeni bhej do", "haan bhej do"];

interface SimResult {
  reply: string;
  action: string;
  orderCode?: string;
  orderTotal?: number;
  suggestions?: string[];
}

export function SettingsPanel() {
  const router = useRouter();
  const { data: state, refresh } = useStoreData();

  const [name, setName] = useState(state?.store.name ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const [waPhoneId, setWaPhoneId] = useState(state?.store.whatsappPhoneNumberId ?? "");
  const [waNotify, setWaNotify] = useState(state?.store.whatsappNotifyNumber ?? "");
  const [waAccessToken, setWaAccessToken] = useState("");
  const [waAppSecret, setWaAppSecret] = useState("");
  const [savingWa, setSavingWa] = useState(false);
  const [clearWaBusy, setClearWaBusy] = useState(false);
  const [checkBusy, setCheckBusy] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    ok: boolean;
    phoneNumber?: string;
    verifiedName?: string;
    qualityRating?: string;
    error?: string;
    checks?: Record<string, boolean | string | null>;
  } | null>(null);

  const [simInput, setSimInput] = useState("");
  const [simBusy, setSimBusy] = useState(false);
  const [simResult, setSimResult] = useState<SimResult | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  const [callInput, setCallInput] = useState("");
  const [callBusy, setCallBusy] = useState(false);
  const [callResult, setCallResult] = useState<SimResult | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);

  const recorder = useRecorder();
  const [voiceConsent, setVoiceConsent] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState<"upload" | "remove" | null>(null);

  if (!state) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const customerLink = `${origin}/s/${state.store.slug}`;
  const webhookUrl = `${origin}/api/whatsapp/webhook`;
  const verifyToken = state.whatsappWebhookVerifyToken || "";
  const toolUrl = `${origin}/api/voice-agents/tool`;
  const voiceToken = state.store.voiceAgentToken || "";
  const isDemo = state.store.slug === "demo";
  const sharedLine = state.sharedWhatsApp;
  const sharedNumber = sharedLine?.number || "";
  const sharedPrefill = `Hi Shopline! [shop:${state.store.slug}]`;
  const sharedWaLink = sharedNumber
    ? `https://wa.me/${sharedNumber}?text=${encodeURIComponent(sharedPrefill)}`
    : "";

  const agentPrompt = `You are the phone ordering assistant for ${state.store.name}. Understand the caller in their language. Confirm item names, quantities and total before placing the order. When you have the order details or need to answer, call the tool "place_shop_order" with { "from": caller's phone number, "message": caller's words }. Speak the tool's "reply" back word for word. If the reply asks a clarifying question, wait for the caller's answer and call the tool again with the same phone number. Never invent prices or items.`;

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800);
    } catch {
      setError("Clipboard is blocked here — select and copy manually.");
    }
  }

  async function saveProfile(patch: { name?: string; ownerLang?: LangCode }) {
    setError(null);
    setNotice(null);
    setSavingProfile(true);
    try {
      await clientUpdateStore(patch);
      await refresh();
      setNotice("Store profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the store profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveWhatsApp() {
    setError(null);
    setNotice(null);
    setSavingWa(true);
    try {
      const patch: Parameters<typeof clientUpdateStore>[0] = {
        whatsappPhoneNumberId: waPhoneId.trim() || null,
        whatsappNotifyNumber: waNotify.trim() || null,
      };
      if (waAccessToken.trim()) patch.whatsappAccessToken = waAccessToken.trim();
      if (waAppSecret.trim()) patch.whatsappAppSecret = waAppSecret.trim();
      await clientUpdateStore(patch);
      await refresh();
      setWaAccessToken("");
      setWaAppSecret("");
      setNotice("WhatsApp settings saved for this shop.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save WhatsApp settings.");
    } finally {
      setSavingWa(false);
    }
  }

  async function clearWhatsAppCredentials() {
    if (
      !window.confirm(
        "Remove saved WhatsApp credentials and numbers from this shop? You will need to paste them again to reconnect."
      )
    ) {
      return;
    }
    setError(null);
    setNotice(null);
    setClearWaBusy(true);
    try {
      await clientUpdateStore({
        whatsappPhoneNumberId: null,
        whatsappNotifyNumber: null,
        whatsappAccessToken: null,
        whatsappAppSecret: null,
      });
      setWaPhoneId("");
      setWaNotify("");
      setWaAccessToken("");
      setWaAppSecret("");
      setCheckResult(null);
      await refresh();
      setNotice("Saved WhatsApp credentials removed from this shop.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove WhatsApp credentials.");
    } finally {
      setClearWaBusy(false);
    }
  }

  async function testWhatsAppConnection() {
    setCheckBusy(true);
    setCheckResult(null);
    setError(null);
    try {
      const res = await clientWhatsAppCheck();
      setCheckResult({ ...res.result, checks: res.checks });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not run the WhatsApp connection check.");
    } finally {
      setCheckBusy(false);
    }
  }

  async function runSim(text: string) {
    const trimmed = text.trim();
    if (!trimmed || simBusy) return;
    setSimError(null);
    setSimBusy(true);
    try {
      const res = await clientWhatsAppSimulate({
        message: trimmed,
        phone: "919999900001",
        name: "WhatsApp Customer",
      });
      setSimResult({
        reply: res.reply,
        action: res.action,
        orderCode: res.order?.code,
        orderTotal: res.order?.total,
        suggestions: res.suggestions,
      });
      setSimInput("");
      if (res.order) {
        await refresh();
        window.dispatchEvent(new CustomEvent("shopline:refresh"));
      }
    } catch (err) {
      setSimError(err instanceof Error ? err.message : "Could not simulate the message.");
    } finally {
      setSimBusy(false);
    }
  }

  async function runCallSim(text: string) {
    const trimmed = text.trim();
    if (!trimmed || callBusy) return;
    setCallError(null);
    setCallBusy(true);
    try {
      const res = await clientVoiceAgentSimulate({
        message: trimmed,
        phone: "919000000002",
        name: "Call Customer",
      });
      setCallResult({
        reply: res.reply,
        action: res.action,
        orderCode: res.order?.code,
        orderTotal: res.order?.total,
        suggestions: res.suggestions,
      });
      setCallInput("");
      if (res.order) {
        await refresh();
        window.dispatchEvent(new CustomEvent("shopline:refresh"));
      }
    } catch (err) {
      setCallError(err instanceof Error ? err.message : "Could not simulate the call.");
    } finally {
      setCallBusy(false);
    }
  }

  async function rotateToken() {
    if (
      !window.confirm(
        "Rotate the phone-agent token? Existing Voice Agents using the old token will stop working until updated."
      )
    )
      return;
    setRotating(true);
    setError(null);
    try {
      await clientUpdateStore({ rotateVoiceAgentToken: true });
      await refresh();
      setNotice("New Voice Agents token generated. Update your agent tool header.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rotate the token.");
    } finally {
      setRotating(false);
    }
  }

  async function saveVoiceBlob(blob: Blob) {
    setNotice(null);
    setError(null);
    if (!voiceConsent) {
      setError("Tick the consent box before saving your voice.");
      return;
    }
    setVoiceBusy("upload");
    try {
      const wav = await encodeWav(blob, 15);
      if (wav.duration < 5) {
        throw new Error("Record at least 5 seconds — 10 to 15 seconds works best.");
      }
      await clientCreateVoiceClone(wav.blob, true);
      await refresh();
      setNotice("Your voice is saved. Khata reminders will now play in your voice.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your voice.");
    } finally {
      setVoiceBusy(null);
    }
  }

  async function toggleVoiceRecord() {
    setError(null);
    if (recorder.recording) {
      const blob = await recorder.stopAndGet();
      if (blob) await saveVoiceBlob(blob);
      return;
    }
    await recorder.start();
  }

  async function handleVoiceUpload(file: File | null) {
    if (!file) return;
    await saveVoiceBlob(file);
  }

  async function removeVoiceClone() {
    if (!window.confirm("Remove your saved voice? Reminders will go back to the standard Sarvam voice.")) {
      return;
    }
    setNotice(null);
    setError(null);
    setVoiceBusy("remove");
    try {
      await clientDeleteVoiceClone();
      await refresh();
      setNotice("Saved voice removed. Reminders will use the standard Sarvam voice.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove your saved voice.");
    } finally {
      setVoiceBusy(null);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/login?mode=signin");
    router.refresh();
  }

  async function resetDemo() {
    if (!window.confirm("Reset the demo store back to seed data? This clears live orders, khata, chats and saved WhatsApp credentials.")) return;
    try {
      await clientResetDemo();
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset the demo store.");
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-[17px] font-extrabold tracking-tight text-ink">Channels &amp; settings</h2>
        <p className="text-[12px] text-ink/50">
          Connect WhatsApp and phone calls, share your test line, and manage your shop account.
        </p>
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
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      {/* Shared Shopline WhatsApp line */}
      <section className="rounded-2xl border-2 border-ink bg-white p-4 shadow-[4px_4px_0_0_var(--ink)]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`grid h-8 w-8 place-items-center rounded-xl border-2 border-ink ${
                sharedLine?.configured ? "bg-[#DFF1E7] text-forest" : "bg-[#FDF1CC] text-clay"
              }`}
            >
              <Icon name="phone" size={16} />
            </span>
            <div>
              <h3 className="text-[14px] font-extrabold text-ink">Your Shopline WhatsApp line</h3>
              <p className="text-[11.5px] text-ink/50">
                Every shop gets the shared Shopline WhatsApp line. Customers tap your link or send
                your shop code — replies, orders and owner alerts come from this number.
              </p>
            </div>
          </div>
          <span
            className={[
              "rounded-full border px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-wide",
              sharedLine?.configured
                ? "border-forest/25 bg-[#DFF1E7] text-forest"
                : "border-ink/15 bg-cream text-ink/50",
            ].join(" ")}
          >
            {sharedLine?.configured ? "Connected" : "Platform setup"}
          </span>
        </div>

        {sharedLine?.configured && sharedNumber ? (
          <>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-ink/10 bg-cream/60 p-2.5">
                <span className="block text-[10px] font-extrabold uppercase tracking-wide text-ink/45">
                  Assigned number
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate text-[14px] font-extrabold text-ink">
                    +{sharedNumber}
                  </code>
                  <button
                    type="button"
                    onClick={() => copy(`+${sharedNumber}`, "shared-num")}
                    className="rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink/70 hover:border-ink/40"
                  >
                    {copied === "shared-num" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
              <div className="rounded-xl border border-ink/10 bg-cream/60 p-2.5">
                <span className="block text-[10px] font-extrabold uppercase tracking-wide text-ink/45">
                  Your shop code
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate text-[14px] font-extrabold text-ink">
                    shop:{state.store.slug}
                  </code>
                  <button
                    type="button"
                    onClick={() => copy(state.store.slug, "shop-code")}
                    className="rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink/70 hover:border-ink/40"
                  >
                    {copied === "shop-code" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            </div>
            <div className="mt-2 rounded-xl border border-ink/10 bg-cream/60 p-2.5">
              <span className="block text-[10px] font-extrabold uppercase tracking-wide text-ink/45">
                Shareable WhatsApp link — prefills your shop code
              </span>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-ink">
                  {sharedWaLink}
                </code>
                <button
                  type="button"
                  onClick={() => copy(sharedWaLink, "shared-link")}
                  className="rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink/70 hover:border-ink/40"
                >
                  {copied === "shared-link" ? "Copied" : "Copy link"}
                </button>
                <a
                  href={sharedWaLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-ink bg-ink px-2.5 py-1 text-[10.5px] font-extrabold text-paper hover:bg-forest"
                >
                  Open <Icon name="arrow" size={11} />
                </a>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink/50">
              Customers who open this link are routed to your shop automatically; their later
              messages stay connected for 30 days. To switch shops, they tap that shop&apos;s link
              or send its code. Prefer your own WhatsApp Business number? Connect it in the optional
              section below.
            </p>
          </>
        ) : (
          <div className="mt-3 rounded-xl border border-ink/10 bg-cream/60 p-2.5 text-[11.5px] leading-relaxed text-ink/55">
            <p>
              <b className="text-ink/70">The shared Shopline line is not connected on this deployment yet.</b>{" "}
              Add the platform&apos;s Meta WhatsApp number on the server and every shop gets it
              automatically.
            </p>
            <p className="mt-1">
              Setup check: number {sharedLine?.numberConfigured ? "✓" : "missing"} · access token{" "}
              {sharedLine?.accessTokenConfigured ? "✓" : "missing"} · webhook secret{" "}
              {sharedLine?.appSecretConfigured ? "✓" : "missing"}.
            </p>
            <p className="mt-1">
              Until then, use the WhatsApp simulator and Test customer window in the section below.
            </p>
          </div>
        )}
      </section>

      {/* Store profile */}
      <section className="rounded-2xl border-2 border-ink bg-white p-4 shadow-[4px_4px_0_0_var(--ink)]">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink">
            <Icon name="shop" size={16} />
          </span>
          <h3 className="text-[14px] font-extrabold text-ink">Store profile</h3>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
              Store name
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => {
                const next = name.trim();
                if (next && next !== state.store.name) void saveProfile({ name: next });
              }}
              className="h-10 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
              Shop language
            </span>
            <select
              value={state.store.ownerLang}
              onChange={(e) => void saveProfile({ ownerLang: e.target.value as LangCode })}
              className="h-10 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[12.5px] font-semibold text-ink outline-none focus:border-ink"
            >
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native} · {l.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {savingProfile && <p className="mt-2 text-[11px] font-semibold text-ink/45">Saving…</p>}
      </section>

      {/* Shopkeeper voice for reminders */}
      <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`grid h-8 w-8 place-items-center rounded-xl border-2 border-ink ${
                state.voiceCloneReady ? "bg-[#DFF1E7] text-forest" : "bg-[#FDF1CC] text-clay"
              }`}
            >
              <Icon name="mic" size={16} />
            </span>
            <div>
              <h3 className="text-[14px] font-extrabold text-ink">Your voice for reminders</h3>
              <p className="text-[11.5px] text-ink/50">
                Record 10–15 seconds of your own voice once. Khata and udhaar reminders will then
                speak in your voice through Sarvam Content Studio — with the standard voice as a
                fallback.
              </p>
            </div>
          </div>
          <span
            className={[
              "rounded-full border px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-wide",
              state.voiceCloneReady
                ? "border-forest/25 bg-[#DFF1E7] text-forest"
                : "border-ink/15 bg-cream text-ink/50",
            ].join(" ")}
          >
            {state.voiceCloneReady ? "Saved" : "Optional"}
          </span>
        </div>

        {isDemo ? (
          <p className="mt-3 rounded-xl border border-ink/10 bg-cream/60 p-2.5 text-[11.5px] leading-relaxed text-ink/55">
            Demo uses the shared shop console. Create your own shop to save your own voice for
            reminders.
          </p>
        ) : (
          <>
            <div className="mt-3 rounded-xl border border-ink/10 bg-cream/60 p-2.5 text-[11.5px] leading-relaxed text-ink/60">
              <b className="text-ink/75">Speak naturally for 10–15 seconds</b> — like you would while
              reminding a customer to pay. Quiet room, one speaker. The clip should contain only
              your voice, and you can re-record or replace it any time.
            </div>

            <label className="mt-3 flex items-start gap-2 text-[11.5px] leading-relaxed text-ink/65">
              <input
                type="checkbox"
                checked={voiceConsent}
                onChange={(e) => setVoiceConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--forest)]"
              />
              <span>
                I confirm this is my own voice and I allow Shopline to use a cloned copy of it for
                this shop&apos;s payment reminders.
              </span>
            </label>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleVoiceRecord()}
                disabled={voiceBusy !== null || recorder.status === "requesting"}
                className={[
                  "inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-4 py-1.5 text-[12px] font-extrabold transition-colors disabled:opacity-45",
                  recorder.recording
                    ? "bg-clay text-white hover:bg-clay/90"
                    : "bg-ink text-paper hover:bg-forest",
                ].join(" ")}
              >
                <Icon name={recorder.recording ? "stop" : "mic"} size={13} />
                {voiceBusy === "upload"
                  ? "Saving…"
                  : recorder.recording
                  ? `Stop & save (${recorder.seconds}s)`
                  : state.voiceCloneReady
                  ? "Record a new sample"
                  : "Record 10–15s sample"}
              </button>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/20 bg-white px-4 py-1.5 text-[12px] font-bold text-ink/70 hover:border-ink/40">
                <Icon name="upload" size={13} />
                <span>{voiceBusy === "upload" ? "Saving…" : "Upload recording"}</span>
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  disabled={voiceBusy !== null}
                  onChange={(e) => {
                    void handleVoiceUpload(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
              </label>

              {state.voiceCloneReady && (
                <button
                  type="button"
                  onClick={() => void removeVoiceClone()}
                  disabled={voiceBusy !== null}
                  className="rounded-full border border-ink/20 bg-white px-4 py-1.5 text-[12px] font-bold text-clay hover:border-clay/50 disabled:opacity-45"
                >
                  {voiceBusy === "remove" ? "Removing…" : "Remove my voice"}
                </button>
              )}
            </div>

            {recorder.error && (
              <p className="mt-2 text-[11.5px] font-semibold text-clay">{recorder.error}</p>
            )}
            {state.voiceCloneReady && (
              <p className="mt-2 text-[11.5px] font-semibold text-forest">
                Your voice is saved — new Khata and Agents reminders will use it automatically.
              </p>
            )}
            <p className="mt-2 text-[10.5px] leading-relaxed text-ink/45">
              Recordings are converted to a clean WAV clip in your browser, then sent directly to
              Sarvam Content Studio. You can remove your voice at any time.
            </p>
          </>
        )}
      </section>

      {/* WhatsApp setup */}
      <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`grid h-8 w-8 place-items-center rounded-xl border-2 border-ink ${state.whatsappConfigured ? "bg-[#DFF1E7] text-forest" : "bg-[#FDF1CC] text-clay"}`}>
              <Icon name="phone" size={16} />
            </span>
            <div>
              <h3 className="text-[14px] font-extrabold text-ink">Your own WhatsApp number (optional)</h3>
              <p className="text-[11.5px] text-ink/50">
                Already have a WhatsApp Business number? Connect it here. Shops without their own
                number use the shared Shopline WhatsApp line above automatically.
              </p>
            </div>
          </div>
          <span
            className={[
              "rounded-full border px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-wide",
              state.whatsappConfigured
                ? "border-forest/25 bg-[#DFF1E7] text-forest"
                : "border-ink/15 bg-cream text-ink/50",
            ].join(" ")}
          >
            {state.whatsappConfigured ? "Own line connected" : "Optional"}
          </span>
        </div>

        <div className="mt-3 grid gap-2 text-[11.5px] leading-relaxed text-ink/60">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink/10 bg-cream/60 p-2.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-ink/45">1 · Webhook URL</span>
            <code className="min-w-0 flex-1 truncate font-semibold text-ink">{webhookUrl}</code>
            <button
              type="button"
              onClick={() => copy(webhookUrl, "webhook")}
              className="rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink/70 hover:border-ink/40"
            >
              {copied === "webhook" ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink/10 bg-cream/60 p-2.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-ink/45">2 · Verify token</span>
            {verifyToken ? (
              <>
                <code className="min-w-0 flex-1 truncate font-semibold text-ink">{verifyToken}</code>
                <button
                  type="button"
                  onClick={() => copy(verifyToken, "verify")}
                  className="rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink/70 hover:border-ink/40"
                >
                  {copied === "verify" ? "Copied" : "Copy"}
                </button>
              </>
            ) : (
              <span className="text-clay">
                Deployment is missing WHATSAPP_VERIFY_TOKEN — add it in Vercel env.
              </span>
            )}
          </div>
        </div>
        <div className="mt-2 space-y-1 rounded-xl border border-ink/10 bg-cream/50 p-2.5 text-[11px] leading-relaxed text-ink/55">
          <p>
            <b className="text-ink/70">1 · Meta app:</b> Add WhatsApp → copy the <b>Phone number ID</b>,
            create a System User permanent token (<code className="font-semibold">whatsapp_business_messaging</code>)
            and copy the App secret.
          </p>
          <p>
            <b className="text-ink/70">2 · Webhook:</b> In Meta → Configuration → Webhook, paste the URL +
            verify token above, subscribe to <b>messages</b>. Using Meta&apos;s free test number? Add your
            own WhatsApp number as a test recipient first.
          </p>
          <p>
            <b className="text-ink/70">3 · Connect:</b> Paste the values below → Save → Test connection.
            Credentials are encrypted and stored only for this shop.
          </p>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
              WhatsApp phone number ID (Meta)
            </span>
            <input
              value={waPhoneId}
              onChange={(e) => setWaPhoneId(e.target.value)}
              placeholder="e.g. 123456789012345"
              inputMode="numeric"
              className="h-10 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
              New-order alerts on WhatsApp (owner number)
            </span>
            <input
              value={waNotify}
              onChange={(e) => setWaNotify(e.target.value)}
              placeholder="e.g. 919876543210"
              inputMode="tel"
              className="h-10 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
              Meta access token{" "}
              {state.whatsappAccessTokenSet && (
                <span className="text-forest">· saved for this shop</span>
              )}
            </span>
            <input
              type="password"
              value={waAccessToken}
              onChange={(e) => setWaAccessToken(e.target.value)}
              placeholder={state.whatsappAccessTokenSet ? "Saved — paste a new token to replace" : "EAAG… permanent token"}
              className="h-10 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
              App secret for webhook signatures{" "}
              {state.whatsappAppSecretSet && <span className="text-forest">· saved</span>}
            </span>
            <input
              type="password"
              value={waAppSecret}
              onChange={(e) => setWaAppSecret(e.target.value)}
              placeholder={state.whatsappAppSecretSet ? "Saved — paste a new secret to replace" : "Optional but recommended"}
              className="h-10 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void saveWhatsApp()}
            disabled={savingWa}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 py-1.5 text-[12px] font-extrabold text-paper transition-colors hover:bg-forest disabled:opacity-45"
          >
            {savingWa ? "Saving…" : "Save WhatsApp settings"} <Icon name="arrow" size={13} />
          </button>
          <button
            type="button"
            onClick={() => void testWhatsAppConnection()}
            disabled={checkBusy}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-4 py-1.5 text-[12px] font-extrabold text-ink disabled:opacity-45"
          >
            {checkBusy ? "Testing…" : "Test connection"}
          </button>
          <button
            type="button"
            onClick={() => void clearWhatsAppCredentials()}
            disabled={clearWaBusy}
            className="rounded-full border border-ink/20 bg-white px-4 py-1.5 text-[12px] font-bold text-clay hover:border-clay/50 disabled:opacity-45"
          >
            {clearWaBusy ? "Removing…" : "Remove credentials"}
          </button>
          <span className="text-[11px] font-semibold text-ink/45">
            Tests the assigned Shopline line when it is connected; otherwise your saved own number.
          </span>
        </div>
        {checkResult && (
          <div
            className={[
              "mt-2 rounded-xl border px-3 py-2.5 text-[11.5px] leading-relaxed",
              checkResult.ok
                ? "border-forest/25 bg-[#EEF5EF] text-forest"
                : "border-clay/30 bg-[#FBEADF] text-clay",
            ].join(" ")}
          >
            {checkResult.ok ? (
              <b>
                Connected to {checkResult.verifiedName || "WhatsApp Business"}
                {checkResult.phoneNumber ? ` · ${checkResult.phoneNumber}` : ""}
              </b>
            ) : (
              <b>{checkResult.error || "WhatsApp connection failed."}</b>
            )}
            {checkResult.checks && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {checkResult.checks.sharedLine !== undefined && (
                  <span
                    className={[
                      "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                      checkResult.checks.sharedLine
                        ? "border-forest/25 bg-white text-forest"
                        : "border-ink/15 bg-white text-ink/45",
                    ].join(" ")}
                  >
                    {checkResult.checks.sharedLine ? "✓" : "–"} Shopline line
                  </span>
                )}
                {[
                  ["Verify token", Boolean(checkResult.checks.verifyToken)],
                  ["Phone number ID", Boolean(checkResult.checks.phoneNumberId)],
                  ["Access token", Boolean(checkResult.checks.accessToken)],
                  ["App secret", Boolean(checkResult.checks.appSecret)],
                  ["Owner alert number", Boolean(checkResult.checks.ownerNotify)],
                ].map(([label, ok]) => (
                  <span
                    key={String(label)}
                    className={[
                      "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                      ok ? "border-forest/25 bg-white text-forest" : "border-ink/15 bg-white text-ink/45",
                    ].join(" ")}
                  >
                    {ok ? "✓" : "–"} {label}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
        <p className="mt-2 text-[10.5px] leading-relaxed text-ink/45">
          Meta only allows free-form owner alerts inside the 24-hour window. For alerts any time,
          create an approved utility template with 4 variables (order code, customer, total, items)
          and set <code className="font-semibold">WHATSAPP_ORDER_ALERT_TEMPLATE</code> +{" "}
          <code className="font-semibold">WHATSAPP_ORDER_ALERT_TEMPLATE_LANG</code> in Vercel.
        </p>

        {/* WhatsApp simulator */}
        <div className="mt-4 rounded-2xl border-2 border-dashed border-ink/15 bg-cream/50 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Icon name="sparkle" size={14} />
            <span className="text-[12px] font-extrabold text-ink">Test the WhatsApp order flow</span>
            <span className="rounded-full border border-ink/10 bg-white px-2 py-0.5 text-[10px] font-semibold text-ink/45">
              works before Meta credentials
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-ink/50">
            Uses the same order brain and creates a real order with a WhatsApp badge. Reuse the same
            test phone across turns so clarifications stick.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WA_SAMPLES.map((s) => (
              <button
                key={s}
                type="button"
                disabled={simBusy}
                onClick={() => void runSim(s)}
                className="rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink/75 hover:border-saffron disabled:opacity-40"
              >
                {s}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSim(simInput);
            }}
            className="mt-2 flex items-center gap-2"
          >
            <input
              value={simInput}
              onChange={(e) => setSimInput(e.target.value)}
              disabled={simBusy}
              placeholder="Type a WhatsApp message, e.g. 2 kg atta aur doodh"
              className="h-10 min-w-0 flex-1 rounded-full border-2 border-ink/15 bg-white px-3.5 text-[12.5px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={simBusy || !simInput.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-3.5 text-[12px] font-extrabold text-ink disabled:opacity-40"
            >
              {simBusy ? "Sending…" : "Send"} <Icon name="send" size={13} />
            </button>
          </form>
          {simError && <p className="mt-2 text-[11.5px] font-semibold text-clay">{simError}</p>}
          {simResult && (
            <div className="mt-2 rounded-xl border border-forest/20 bg-[#EEF5EF] p-3 text-[12.5px] text-ink">
              <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-forest/70">
                <Icon name="phone" size={11} /> WhatsApp reply
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[9.5px] font-bold normal-case text-ink/55">
                  {simResult.action}
                </span>
              </div>
              <p className="mt-1 leading-relaxed">{simResult.reply}</p>
              {simResult.orderCode && (
                <p className="mt-1 text-[11.5px] font-bold text-forest">
                  Order {simResult.orderCode} saved
                  {typeof simResult.orderTotal === "number" ? ` · ₹${simResult.orderTotal}` : ""} — check the Orders tab.
                </p>
              )}
              {simResult.suggestions && simResult.suggestions.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {simResult.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={simBusy}
                      onClick={() => void runSim(s)}
                      className="rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[11px] font-bold text-ink/70 hover:border-saffron disabled:opacity-40"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Phone calls — Voice Agents */}
      <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-[#E7E9FA] text-ink">
              <Icon name="phone" size={16} />
            </span>
            <div>
              <h3 className="text-[14px] font-extrabold text-ink">Phone calls · Sarvam Voice Agents</h3>
              <p className="text-[11.5px] text-ink/50">
                Let customers call your shop number and place orders by voice. A Sarvam Voice Agents
                (Samvaad) agent calls this shop-scoped tool on every turn.
              </p>
            </div>
          </div>
          <span className="rounded-full border border-ink/15 bg-cream px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-wide text-ink/55">
            Tool ready
          </span>
        </div>

        <div className="mt-3 space-y-2 text-[11.5px] leading-relaxed text-ink/60">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink/10 bg-cream/60 p-2.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-ink/45">Tool endpoint</span>
            <code className="min-w-0 flex-1 truncate font-semibold text-ink">{toolUrl}</code>
            <button
              type="button"
              onClick={() => copy(toolUrl, "toolUrl")}
              className="rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink/70 hover:border-ink/40"
            >
              {copied === "toolUrl" ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink/10 bg-cream/60 p-2.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-ink/45">
              x-shopline-token
            </span>
            <code className="min-w-0 flex-1 truncate font-semibold text-ink">{voiceToken || "generating…"}</code>
            <button
              type="button"
              onClick={() => copy(voiceToken, "voiceToken")}
              className="rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink/70 hover:border-ink/40"
            >
              {copied === "voiceToken" ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              onClick={() => void rotateToken()}
              disabled={rotating}
              className="rounded-full border border-clay/30 bg-white px-2.5 py-1 text-[10.5px] font-bold text-clay hover:border-clay disabled:opacity-40"
            >
              {rotating ? "Rotating…" : "Rotate"}
            </button>
          </div>
        </div>

        <ol className="mt-3 space-y-1.5 text-[11.5px] leading-relaxed text-ink/60">
          <li>
            <b className="text-ink">1.</b> Open{" "}
            <a
              href="https://indus.sarvam.ai/samvaad/build/my-agents"
              target="_blank"
              rel="noreferrer"
              className="font-bold text-clay underline decoration-dotted underline-offset-2"
            >
              Sarvam Voice Agents (Samvaad)
            </a>{" "}
            and create an inbound phone agent.
          </li>
          <li>
            <b className="text-ink">2.</b> Add an HTTP tool <code className="font-semibold">place_shop_order</code>{" "}
            → POST the endpoint above, header <code className="font-semibold">x-shopline-token</code>, body{" "}
            <code className="font-semibold">{`{"from": caller_phone, "message": caller_words}`}</code>.
            Speak the returned <code className="font-semibold">reply</code> back to the caller.
          </li>
          <li>
            <b className="text-ink">3.</b> Assign your shop phone number to the agent — call orders
            land in this console with a <b>Phone call</b> badge.
          </li>
        </ol>

        <div className="mt-3 rounded-xl border border-ink/10 bg-cream/50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
              Copyable agent instruction
            </span>
            <button
              type="button"
              onClick={() => copy(agentPrompt, "agentPrompt")}
              className="inline-flex items-center gap-1 rounded-full border border-ink/20 bg-white px-2.5 py-1 text-[10.5px] font-bold text-ink/70 hover:border-ink/40"
            >
              <Icon name="copy" size={11} /> {copied === "agentPrompt" ? "Copied" : "Copy prompt"}
            </button>
          </div>
          <pre className="mt-2 max-h-[140px] overflow-y-auto whitespace-pre-wrap font-sans text-[11.5px] leading-relaxed text-ink/70">
            {agentPrompt}
          </pre>
        </div>

        <div className="mt-3 rounded-2xl border-2 border-dashed border-ink/15 bg-cream/50 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Icon name="sparkle" size={14} />
            <span className="text-[12px] font-extrabold text-ink">Test a phone call order</span>
            <span className="rounded-full border border-ink/10 bg-white px-2 py-0.5 text-[10px] font-semibold text-ink/45">
              same order pipeline
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-ink/50">
            Simulates the Voice Agents tool for this shop and saves the order with a Phone call badge.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {CALL_SAMPLES.map((s) => (
              <button
                key={s}
                type="button"
                disabled={callBusy}
                onClick={() => void runCallSim(s)}
                className="rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink/75 hover:border-saffron disabled:opacity-40"
              >
                {s}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runCallSim(callInput);
            }}
            className="mt-2 flex items-center gap-2"
          >
            <input
              value={callInput}
              onChange={(e) => setCallInput(e.target.value)}
              disabled={callBusy}
              placeholder="What the caller says, e.g. 1 kg cheeni bhej do"
              className="h-10 min-w-0 flex-1 rounded-full border-2 border-ink/15 bg-white px-3.5 text-[12.5px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={callBusy || !callInput.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-3.5 text-[12px] font-extrabold text-ink disabled:opacity-40"
            >
              {callBusy ? "Calling…" : "Send"} <Icon name="send" size={13} />
            </button>
          </form>
          {callError && <p className="mt-2 text-[11.5px] font-semibold text-clay">{callError}</p>}
          {callResult && (
            <div className="mt-2 rounded-xl border border-forest/20 bg-[#EEF5EF] p-3 text-[12.5px] text-ink">
              <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-forest/70">
                <Icon name="phone" size={11} /> Phone agent reply
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[9.5px] font-bold normal-case text-ink/55">
                  {callResult.action}
                </span>
              </div>
              <p className="mt-1 leading-relaxed">{callResult.reply}</p>
              {callResult.orderCode && (
                <p className="mt-1 text-[11.5px] font-bold text-forest">
                  Call order {callResult.orderCode} saved
                  {typeof callResult.orderTotal === "number" ? ` · ₹${callResult.orderTotal}` : ""} — check the Orders tab.
                </p>
              )}
              {callResult.suggestions && callResult.suggestions.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {callResult.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={callBusy}
                      onClick={() => void runCallSim(s)}
                      className="rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[11px] font-bold text-ink/70 hover:border-saffron disabled:opacity-40"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Test customer window */}
      <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-[#DFF1E7] text-forest">
            <Icon name="phone" size={16} />
          </span>
          <div>
            <h3 className="text-[14px] font-extrabold text-ink">Customer test window</h3>
            <p className="text-[11.5px] text-ink/50">
              The phone panel inside the console is a <b>test window</b> for trying voice/text
              orders on this device. Real customers order on your <b>WhatsApp</b> or <b>phone call</b>;
              this shareable link is also a web fallback.
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-xl border border-ink/10 bg-cream px-3 py-2 text-[12px] font-semibold text-ink">
            {customerLink}
          </code>
          <button
            type="button"
            onClick={() => copy(customerLink, "customer")}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-3 py-1.5 text-[11.5px] font-extrabold text-ink"
          >
            <Icon name="copy" size={13} /> {copied === "customer" ? "Copied" : "Copy link"}
          </button>
        </div>
      </section>

      {/* Account */}
      <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-cream text-ink">
            <Icon name="gear" size={16} />
          </span>
          <div>
            <h3 className="text-[14px] font-extrabold text-ink">Account</h3>
            <p className="text-[11.5px] text-ink/50">
              {isDemo
                ? "You're using the shared demo store. Create your own shop to keep your own orders, khata and stock."
                : `Signed in as ${state.user.email} · store slug `}
              {!isDemo && <code className="font-semibold">{state.store.slug}</code>}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {isDemo && (
            <Link
              href="/login?mode=signup"
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 py-1.5 text-[12px] font-extrabold text-paper shadow-[2px_2px_0_0_var(--saffron)] transition-colors hover:bg-forest"
            >
              Create your own shop <Icon name="arrow" size={13} />
            </Link>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-full border-2 border-ink bg-white px-4 py-1.5 text-[12px] font-extrabold text-ink hover:bg-cream"
          >
            {isDemo ? "Sign out of demo" : "Sign out"}
          </button>
          {isDemo && (
            <button
              type="button"
              onClick={() => void resetDemo()}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-white px-4 py-1.5 text-[12px] font-bold text-clay hover:border-clay/50"
            >
              <Icon name="refresh" size={13} /> Reset demo data
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
