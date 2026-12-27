"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";

type Mode = "signin" | "signup";

const DEMO_EMAIL = "demo@shopline.app";

export function LoginForm({ initialMode }: { initialMode: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [busy, setBusy] = useState<null | "auth">(null);
  const [error, setError] = useState<string | null>(null);
  const [demoSession, setDemoSession] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { authenticated?: boolean; user?: { email?: string } }) => {
        if (cancelled) return;
        if (data.authenticated && data.user?.email && data.user.email !== DEMO_EMAIL) {
          router.replace("/store");
          return;
        }
        if (data.authenticated && data.user?.email === DEMO_EMAIL) {
          // Demo users must be able to create their own store without being bounced back.
          setDemoSession(true);
        }
      })
      .catch(() => {
        // Form stays usable even if the session check fails.
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy("auth");
    try {
      const endpoint = mode === "signin" ? "/api/auth/login" : "/api/auth/signup";
      const payload =
        mode === "signin"
          ? { email, password }
          : { email, password, name, storeName };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      router.push("/store");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusy(null);
    }
  }

  return (
    <div className="relative min-h-dvh bg-paper px-4 py-6 sm:py-10">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-[#FBEFD9] to-transparent opacity-80" />
      <div className="relative mx-auto grid max-w-[980px] gap-6 lg:grid-cols-[1fr_420px] lg:items-center">
        <div className="hidden lg:block">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-11 w-11 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink shadow-[3px_3px_0_0_var(--ink)]">
              <Icon name="shop" size={21} />
            </span>
            <span>
              <span className="block text-[22px] font-extrabold leading-none tracking-tight text-ink">
                Shopline
              </span>
              <span className="mt-1 block text-[11px] font-bold uppercase tracking-[0.16em] text-ink/45">
                Dukaan ki awaaz
              </span>
            </span>
          </Link>
          <h1 className="mt-8 text-[38px] font-extrabold leading-[1.08] tracking-tight text-ink">
            Apni dukaan ke liye Shopline shuru karein.
          </h1>
          <p className="mt-4 max-w-[480px] text-[15px] leading-relaxed text-ink/60">
            Create your shop account to get your own customer line, dashboard, khata, stock and
            WhatsApp ordering. Customers send voice notes in their language; your shop gets clean,
            stock-checked orders.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {[
              "Your own customer link",
              "Voice notes → orders",
              "Udhaar khata",
              "Stock from bills",
              "WhatsApp orders",
              "Ask your store",
            ].map((f) => (
              <span
                key={f}
                className="rounded-full border-2 border-ink/15 bg-white px-3 py-1 text-[11.5px] font-bold text-ink/70"
              >
                {f}
              </span>
            ))}
          </div>
          <div className="mt-8 max-w-[460px] rounded-2xl border-2 border-ink bg-white p-4 shadow-[4px_4px_0_0_var(--ink)]">
            <p className="text-[12px] font-bold uppercase tracking-wide text-ink/45">Built with</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink/70">
              Saaras v4 STT · Sarvam 105B · Sarvam Prism · Bulbul v4 TTS · Sarvam Vision Document AI
              · EmbeddingGemma 2 · Gemma 4 · Sarvam Translate
            </p>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[420px]">
          <Link href="/" className="mb-5 flex items-center gap-2.5 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink shadow-[2px_2px_0_0_var(--ink)]">
              <Icon name="shop" size={19} />
            </span>
            <span className="text-[18px] font-extrabold tracking-tight text-ink">Shopline</span>
          </Link>

          {demoSession && (
            <div className="mb-3 rounded-[20px] border-2 border-ink bg-[#FDF1CC] p-3.5 shadow-[3px_3px_0_0_var(--ink)]">
              <p className="text-[12.5px] font-extrabold text-ink">
                You&apos;re exploring the demo store.
              </p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-ink/65">
                Create your own shop below — your console will switch to your store with its own
                customer link, orders, khata and stock.
              </p>
              <Link
                href="/store"
                className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-extrabold text-clay underline decoration-dotted underline-offset-2 hover:text-ink"
              >
                Back to demo console <Icon name="arrow" size={12} />
              </Link>
            </div>
          )}

          <div className="rounded-[26px] border-2 border-ink bg-white p-5 shadow-[5px_5px_0_0_var(--ink)]">
            <div className="mb-3">
              <h2 className="text-[19px] font-extrabold tracking-tight text-ink">
                {mode === "signup" ? "Start your shop" : "Welcome back"}
              </h2>
              <p className="mt-0.5 text-[12px] text-ink/50">
                {mode === "signup"
                  ? "Create your store account and get your own customer line."
                  : "Sign in to your shop console."}
              </p>
            </div>

            <div className="flex rounded-full border-2 border-ink/10 bg-cream p-1">
              {(["signup", "signin"] as Mode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setError(null);
                  }}
                  className={[
                    "flex-1 rounded-full px-3 py-2 text-[12.5px] font-extrabold transition-colors",
                    mode === m ? "bg-ink text-paper" : "text-ink/50 hover:text-ink",
                  ].join(" ")}
                >
                  {m === "signup" ? "Create your shop" : "Sign in"}
                </button>
              ))}
            </div>

            <form onSubmit={submit} className="mt-4 space-y-3">
                {mode === "signup" && (
                  <>
                    <label className="block">
                      <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                        Your name
                      </span>
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Chandan"
                        required
                        autoComplete="name"
                        className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3.5 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                        Store name
                      </span>
                      <input
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        placeholder="e.g. Sharma Kirana Store"
                        required
                        minLength={2}
                        className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3.5 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
                      />
                    </label>
                  </>
                )}
                <label className="block">
                  <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                    Email
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@shop.in"
                    required
                    autoComplete="email"
                    className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3.5 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
                    Password
                  </span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === "signup" ? "At least 6 characters" : "Your password"}
                    required
                    minLength={6}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    className="h-11 w-full rounded-xl border-2 border-ink/15 bg-cream px-3.5 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
                  />
                </label>

                {error && (
                  <div className="flex items-start justify-between gap-2 rounded-xl border border-clay/30 bg-[#FBEADF] px-3 py-2 text-[12px] leading-snug text-clay">
                    <span>{error}</span>
                    <button
                      type="button"
                      onClick={() => setError(null)}
                      className="font-bold"
                      aria-label="Dismiss"
                    >
                      ×
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy !== null}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border-2 border-ink bg-ink text-[13px] font-extrabold text-paper transition-all hover:bg-forest disabled:opacity-50"
                  style={{ boxShadow: "3px 3px 0 0 var(--saffron)" }}
                >
                  {busy === "auth"
                    ? "Please wait…"
                    : mode === "signup"
                    ? "Create my shop"
                    : "Sign in to my shop"}
                  {busy !== "auth" && <Icon name="arrow" size={15} />}
                </button>
                {mode === "signup" && (
                  <p className="text-center text-[11px] text-ink/45">
                    Starts clean with your own catalog and your own Shopline WhatsApp line link —
                    add products from the Stock tab and share your line right after signup.
                  </p>
                )}
              </form>
          </div>

          <div className="mt-4 rounded-[22px] border-2 border-ink/15 bg-white/70 p-4 text-center">
            <p className="text-[12px] font-semibold text-ink/55">
              Just looking around? Preview the shared sample shop first, no signup needed.
            </p>
            <Link
              href="/demo"
              className="mt-2 inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-4 py-2 text-[12.5px] font-extrabold text-ink shadow-[2px_2px_0_0_var(--ink)] transition-colors hover:bg-[#f6cd67]"
            >
              Preview sample shop <Icon name="arrow" size={14} />
            </Link>
            <p className="mt-2 text-[11px] text-ink/40">
              The sample shop is shared and resettable from Settings.
            </p>
          </div>

          <p className="mt-4 text-center text-[11px] text-ink/40">
            <Link href="/" className="underline decoration-dotted underline-offset-2 hover:text-ink">
              Back to home
            </Link>{" "}
            ·{" "}
            <Link href="/chat" className="underline decoration-dotted underline-offset-2 hover:text-ink">
              Customer test line
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
