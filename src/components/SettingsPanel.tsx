"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  clientResetDemo,
  clientUpdateStore,
  clientWhatsAppSimulate,
} from "@/lib/client";
import { LANGS } from "@/lib/language";
import { useStoreData } from "@/lib/store-context";
import type { LangCode } from "@/lib/types";
import { Icon } from "./icons";

const WA_SAMPLES = [
  "2 kg atta aur doodh bhej do",
  "500ml wala",
  "haan bhej do",
];

export function SettingsPanel() {
  const router = useRouter();
  const { data: state, refresh } = useStoreData();
  const [name, setName] = useState(state?.store.name ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [waPhoneId, setWaPhoneId] = useState(state?.store.whatsappPhoneNumberId ?? "");
  const [waNotify, setWaNotify] = useState(state?.store.whatsappNotifyNumber ?? "");
  const [savingWa, setSavingWa] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const [simInput, setSimInput] = useState("");
  const [simBusy, setSimBusy] = useState(false);
  const [simResult, setSimResult] = useState<{
    reply: string;
    action: string;
    orderCode?: string;
    orderTotal?: number;
    suggestions?: string[];
  } | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  if (!state) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const customerLink = `${origin}/s/${state.store.slug}`;
  const webhookUrl = `${origin}/api/whatsapp/webhook`;

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800);
    } catch {
      setError("Clipboard is blocked here — select and copy the link manually.");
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
      await clientUpdateStore({
        whatsappPhoneNumberId: waPhoneId.trim() || null,
        whatsappNotifyNumber: waNotify.trim() || null,
      });
      await refresh();
      setNotice("WhatsApp settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save WhatsApp settings.");
    } finally {
      setSavingWa(false);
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

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/login?mode=signin");
    router.refresh();
  }

  async function resetDemo() {
    if (!window.confirm("Reset the demo store back to seed data? This clears live orders, khata and chats.")) return;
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
        <h2 className="text-[17px] font-extrabold tracking-tight text-ink">Store settings</h2>
        <p className="text-[12px] text-ink/50">
          Share your customer line, connect WhatsApp, and manage your account.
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
              Shop language (dashboard, notes, replies)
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

      {/* Customer line */}
      <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-[#DFF1E7] text-forest">
            <Icon name="phone" size={16} />
          </span>
          <div>
            <h3 className="text-[14px] font-extrabold text-ink">Customer line link</h3>
            <p className="text-[11.5px] text-ink/50">
              Customers open this link to send voice notes or text orders — no app needed.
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

      {/* WhatsApp */}
      <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-[#DFF1E7] text-forest">
              <Icon name="phone" size={16} />
            </span>
            <div>
              <h3 className="text-[14px] font-extrabold text-ink">WhatsApp ordering</h3>
              <p className="text-[11.5px] text-ink/50">
                Customers send voice notes or text on WhatsApp; Shopline replies and logs the order
                with a WhatsApp badge.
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
            {state.whatsappConfigured ? "Connected" : "Credentials needed"}
          </span>
        </div>

        <p className="mt-3 rounded-xl border border-ink/10 bg-cream/60 p-3 text-[11.5px] leading-relaxed text-ink/60">
          Point a Meta WhatsApp Cloud API webhook to this URL, set the same verify token in Vercel
          (<code className="font-semibold">WHATSAPP_VERIFY_TOKEN</code>), and add{" "}
          <code className="font-semibold">WHATSAPP_ACCESS_TOKEN</code> +{" "}
          <code className="font-semibold">WHATSAPP_PHONE_NUMBER_ID</code>. Then paste the phone
          number ID below. Voice notes are transcribed with Saaras and replies can be spoken back
          with Bulbul.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-xl border border-ink/10 bg-cream px-3 py-2 text-[12px] font-semibold text-ink">
            {webhookUrl}
          </code>
          <button
            type="button"
            onClick={() => copy(webhookUrl, "webhook")}
            className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-white px-3 py-1.5 text-[11.5px] font-bold text-ink/70 hover:border-ink/40 hover:text-ink"
          >
            <Icon name="copy" size={13} /> {copied === "webhook" ? "Copied" : "Copy webhook URL"}
          </button>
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
              Shop owner WhatsApp number (new-order alerts)
            </span>
            <input
              value={waNotify}
              onChange={(e) => setWaNotify(e.target.value)}
              placeholder="e.g. 919876543210"
              inputMode="tel"
              className="h-10 w-full rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={() => void saveWhatsApp()}
          disabled={savingWa}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 py-1.5 text-[12px] font-extrabold text-paper transition-colors hover:bg-forest disabled:opacity-45"
        >
          {savingWa ? "Saving…" : "Save WhatsApp settings"} <Icon name="arrow" size={13} />
        </button>

        {/* Simulator */}
        <div className="mt-4 rounded-2xl border-2 border-dashed border-ink/15 bg-cream/50 p-3.5">
          <div className="flex items-center gap-2">
            <Icon name="sparkle" size={14} />
            <span className="text-[12px] font-extrabold text-ink">Try the WhatsApp flow now</span>
            <span className="rounded-full border border-ink/10 bg-white px-2 py-0.5 text-[10px] font-semibold text-ink/45">
              no Meta credentials needed
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-ink/50">
            Sends a simulated customer WhatsApp message through the same order brain, saves the
            order with a WhatsApp badge, and returns the reply. Use the same phone across turns so
            clarifications stick.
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
          {simError && (
            <p className="mt-2 text-[11.5px] font-semibold text-clay">{simError}</p>
          )}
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
                  Order {simResult.orderCode} saved{typeof simResult.orderTotal === "number" ? ` · ₹${simResult.orderTotal}` : ""} — check the Orders tab.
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

      {/* Account */}
      <section className="rounded-2xl border-2 border-ink/10 bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-cream text-ink">
            <Icon name="gear" size={16} />
          </span>
          <div>
            <h3 className="text-[14px] font-extrabold text-ink">Account</h3>
            <p className="text-[11.5px] text-ink/50">
              {state.store.slug === "demo"
                ? "You're using the shared demo store. Create your own shop to keep your own orders, khata and stock."
                : `Signed in as ${state.user.email} · store slug `}
              {state.store.slug !== "demo" && (
                <code className="font-semibold">{state.store.slug}</code>
              )}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {state.store.slug === "demo" && (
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
            {state.store.slug === "demo" ? "Sign out of demo" : "Sign out"}
          </button>
          {state.store.slug === "demo" && (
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
