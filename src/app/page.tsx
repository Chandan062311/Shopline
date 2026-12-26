import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";

const SARVAM_PRODUCTS: { name: string; role: string; model: string; icon: IconName; tint: string }[] = [
  {
    name: "Saaras v4",
    role: "Hears the customer",
    model: "Speech to text · 23 languages",
    icon: "mic",
    tint: "bg-[#FDF1CC]",
  },
  {
    name: "Sarvam 105B",
    role: "Understands the order",
    model: "LLM · strict JSON + answers",
    icon: "sparkle",
    tint: "bg-[#DFF1E7]",
  },
  {
    name: "Bulbul v4 Flash",
    role: "Speaks back",
    model: "Text to speech · 11 languages",
    icon: "volume",
    tint: "bg-[#FCE7D5]",
  },
  {
    name: "Sarvam Prism",
    role: "Gates confirmations",
    model: "Decisions API · probabilities",
    icon: "prism",
    tint: "bg-[#E7E9FA]",
  },
  {
    name: "Sarvam Vision",
    role: "Reads rate lists",
    model: "Document AI · Extract",
    icon: "doc",
    tint: "bg-[#FBEADF]",
  },
  {
    name: "Mayura / Translate",
    role: "Bridges languages",
    model: "Translation · 11–23 languages",
    icon: "refresh",
    tint: "bg-[#EFEBDE]",
  },
];

const FEATURES: { title: string; hindi: string; body: string; icon: IconName; tint: string }[] = [
  {
    title: "Voice notes become orders",
    hindi: "बोलिए, ऑर्डर तैयार",
    body: "A customer sends a voice note in Hindi, Hinglish or Tamil. Saaras transcribes it, 105B builds the order against your real catalog, and Bulbul asks back by voice when something is ambiguous — “500ml ya 1 litre?”.",
    icon: "mic",
    tint: "bg-[#FDF1CC]",
  },
  {
    title: "Ask your store by voice",
    hindi: "दुकान से पूछिए",
    body: "“Aaj kitne order aaye? Ramesh ka udhaar kitna hai?” Saaras listens, 105B reads your live store data, and Bulbul answers out loud in your language.",
    icon: "sparkle",
    tint: "bg-[#DFF1E7]",
  },
  {
    title: "Khata with voice reminders",
    hindi: "उधार का हिसाब",
    body: "“Ramesh ko 500 udhaar likh do.” The ledger updates and reads the new balance back. Generate a polite payment reminder voice note in the customer's own language.",
    icon: "wallet",
    tint: "bg-[#FCE7D5]",
  },
  {
    title: "Snap a rate list, get a catalog",
    hindi: "कागज़ से कैटलॉग",
    body: "Upload a photo of your handwritten or printed rate list or a supplier bill. Sarvam Vision extracts item names, units and prices; you review every row before importing.",
    icon: "doc",
    tint: "bg-[#E7E9FA]",
  },
  {
    title: "Restock drafts, translated",
    hindi: "सामान की लिस्ट",
    body: "Low-stock items become a supplier order drafted by 105B and translated into the distributor's language with Mayura / Sarvam Translate. Copy and send.",
    icon: "truck",
    tint: "bg-[#FBEADF]",
  },
];

function Wave({ bars = 16, dark = false }: { bars?: number; dark?: boolean }) {
  return (
    <span className="flex items-center gap-[2px]" aria-hidden="true">
      {Array.from({ length: bars }).map((_, i) => {
        const h = 5 + ((i * 7 + 3) % 9) + (i % 3 === 0 ? 3 : 0);
        return (
          <span
            key={i}
            className={`w-[2px] rounded-full ${dark ? "bg-saffron/90" : "bg-ink/25"}`}
            style={{ height: `${h}px` }}
          />
        );
      })}
    </span>
  );
}

export default function Home() {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-paper">
      {/* Background accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-mustard/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 top-40 h-80 w-80 rounded-full bg-[#BFE9D2]/50 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgba(21,35,27,0.10) 1px, transparent 0)",
          backgroundSize: "22px 22px",
        }}
      />

      {/* Header */}
      <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-5">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink shadow-[3px_3px_0_0_var(--ink)]">
            <Icon name="shop" size={20} />
          </span>
          <span>
            <span className="block text-[18px] font-extrabold leading-none tracking-tight text-ink">
              Shopline
            </span>
            <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.18em] text-clay">
              Dukaan ki awaaz
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-6 text-[13px] font-bold text-ink/65 md:flex">
          <a href="#how" className="transition-colors hover:text-ink">
            How it works
          </a>
          <a href="#stack" className="transition-colors hover:text-ink">
            Sarvam stack
          </a>
          <a href="#try" className="transition-colors hover:text-ink">
            See how it works
          </a>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/login?mode=signin"
            className="hidden rounded-full px-3 py-2 text-[12.5px] font-extrabold text-ink/65 transition-colors hover:bg-white hover:text-ink sm:inline-flex"
          >
            Sign in
          </Link>
          <Link
            href="/login?mode=signup"
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-4 py-2 text-[12.5px] font-extrabold text-paper shadow-[3px_3px_0_0_var(--saffron)] transition-all hover:bg-forest active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
          >
            Start your shop <Icon name="arrow" size={14} />
          </Link>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pb-14 pt-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:pt-10">
          <div>
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border-2 border-ink bg-cream px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink shadow-[2px_2px_0_0_var(--ink)]">
              <span className="inline-block h-2 w-2 rounded-full bg-saffron" />
              Voice-first order desk · Built on Sarvam AI
            </div>

            <h1 className="mt-5 text-[42px] font-extrabold leading-[0.98] tracking-[-0.03em] text-ink sm:text-[56px] lg:text-[64px]">
              Bol ke order.
              <br />
              <span className="relative inline-block">
                <span className="relative z-10">Seedha dukaan tak.</span>
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1 left-0 z-0 h-4 w-full -rotate-1 rounded-sm bg-mustard/80 sm:h-5"
                />
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink/65 sm:text-[16.5px]">
              Shopline is a <strong className="font-bold text-ink">voice-first order desk for Indian kirana stores</strong>. Customers
              send a voice note in their own language; the shopkeeper gets a clean, stock-checked
              order — and can run khata, stock and restocking simply by speaking.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/login?mode=signup"
                className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-ink px-5 py-3 text-[14px] font-extrabold text-paper shadow-[4px_4px_0_0_var(--saffron)] transition-all hover:bg-forest active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
              >
                Start your shop <Icon name="arrow" size={16} />
              </Link>
              <Link
                href="/demo"
                className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-5 py-3 text-[14px] font-extrabold text-ink shadow-[4px_4px_0_0_var(--ink)] transition-all hover:bg-mustard active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
              >
                <Icon name="play" size={15} /> See sample shop
              </Link>
            </div>
            <p className="mt-3 text-[12px] font-semibold text-ink/50">
              Already have a shop account?{" "}
              <Link href="/login?mode=signin" className="text-clay underline decoration-dotted underline-offset-2 hover:text-ink">
                Sign in
              </Link>{" "}
              · Or open the{" "}
              <Link href="/chat" className="text-clay underline decoration-dotted underline-offset-2 hover:text-ink">
                customer line
              </Link>
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11.5px] font-bold text-ink/50">
              <span className="inline-flex items-center gap-1.5">
                <Icon name="mic" size={14} /> Speak in 11 languages
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="doc" size={14} /> Snap your rate list
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="prism" size={14} /> Confirmations gated by Prism
              </span>
            </div>
          </div>

          {/* Phone mockup */}
          <div className="relative mx-auto w-full max-w-[380px]">
            <div className="absolute -left-3 top-16 z-20 -rotate-3 rounded-xl border-2 border-ink bg-white px-3 py-2 shadow-[3px_3px_0_0_var(--ink)] sm:-left-10">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-ink/50">
                <Icon name="mic" size={12} /> Saaras
              </div>
              <div className="text-[11.5px] font-bold text-ink">Heard: “do kilo atta, ek doodh”</div>
            </div>
            <div className="absolute -right-2 bottom-20 z-20 rotate-3 rounded-xl border-2 border-ink bg-mustard px-3 py-2 shadow-[3px_3px_0_0_var(--ink)] sm:-right-8">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-ink/60">
                <Icon name="prism" size={12} /> Prism
              </div>
              <div className="text-[11.5px] font-extrabold text-ink">confirm 0.98 · place it</div>
            </div>

            <div className="rounded-[32px] border-2 border-ink bg-forest p-3 shadow-[10px_10px_0_0_var(--ink)]">
              <div className="flex items-center gap-3 px-1.5 pb-2.5 pt-1 text-paper">
                <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-paper/25 bg-mustard text-ink">
                  <Icon name="shop" size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-bold leading-tight">Sharma Kirana Store</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-medium text-mint">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-mint" />
                    Voice ordering · online
                  </div>
                </div>
                <span className="rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-bold text-paper/75">
                  हिन्दी
                </span>
              </div>

              <div className="space-y-2.5 rounded-[22px] bg-[#F6F1E4] p-3">
                <div className="flex justify-end">
                  <div className="max-w-[86%] rounded-2xl rounded-br-md border border-ink bg-forest px-3 py-2 text-paper">
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-white/10">
                        <Icon name="play" size={10} />
                      </span>
                      <Wave bars={14} dark />
                      <span className="text-[10px] font-semibold text-paper/60">0:04</span>
                    </div>
                    <p className="text-[12.5px] italic leading-relaxed text-paper/90">
                      “भैया, दो किलो आटा और एक दूध भेज दो।”
                    </p>
                  </div>
                </div>

                <div className="flex justify-start">
                  <div className="max-w-[86%] rounded-2xl rounded-bl-md border border-ink/10 bg-white px-3 py-2 text-ink shadow-sm">
                    <p className="text-[12.5px] leading-relaxed">
                      नमस्ते! 500ml वाला दूध ₹28 का लूँ या 1L वाला ₹56 का?
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-semibold text-ink/35">
                      <Icon name="volume" size={11} /> Bulbul voice reply
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <div className="max-w-[86%] rounded-2xl rounded-br-md border border-ink bg-forest px-3 py-2 text-[12.5px] text-paper">
                    “एक लीटर वाला दूध भेज दो।”
                  </div>
                </div>

                <div className="flex justify-start">
                  <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-ink/10 bg-white px-3 py-2 text-ink shadow-sm">
                    <p className="text-[12.5px] leading-relaxed">
                      2 किलो आटा ₹64 + 1L दूध ₹56 = कुल <strong>₹120</strong>. भेज दूँ?
                    </p>
                  </div>
                </div>

                <div className="ml-auto max-w-[86%] rounded-2xl border-2 border-ink bg-white p-2.5 shadow-[3px_3px_0_0_var(--ink)]">
                  <div className="flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wide text-forest">
                    <span className="inline-flex items-center gap-1">
                      <Icon name="check" size={11} /> Order placed
                    </span>
                    <span className="rounded-full bg-ink px-1.5 py-0.5 text-paper">#1045</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-ink/70">
                    <span>Atta × 2 kg · Doodh × 1 L</span>
                    <strong className="text-ink">₹120</strong>
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex items-center gap-2 px-1 pb-1">
                <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-mustard text-ink">
                  <Icon name="mic" size={16} />
                </span>
                <span className="flex h-9 flex-1 items-center rounded-full border-2 border-ink/20 bg-cream/95 px-3 text-[11px] font-medium text-ink/35">
                  Ya order likhiye…
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-ink text-paper">
                  <Icon name="send" size={14} />
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Sarvam stack */}
        <section id="stack" className="mx-auto w-full max-w-6xl px-5 pb-16">
          <div className="rounded-[28px] border-2 border-ink bg-white p-5 shadow-[6px_6px_0_0_var(--ink)] sm:p-7">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-clay">
                  Built on Sarvam AI
                </p>
                <h2 className="mt-1 text-[24px] font-extrabold tracking-tight text-ink sm:text-[30px]">
                  Six Sarvam products, one shop loop.
                </h2>
              </div>
              <p className="max-w-md text-[13px] leading-relaxed text-ink/55">
                Sarvam is not a side call here — speech in, understanding, decisions, speech out
                and document reading are the product.
              </p>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {SARVAM_PRODUCTS.map((p) => (
                <div
                  key={p.name}
                  className="flex items-start gap-3 rounded-2xl border-2 border-ink/10 bg-cream/60 p-3.5 transition-colors hover:border-ink/30"
                >
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink ${p.tint} text-ink`}
                  >
                    <Icon name={p.icon} size={18} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-extrabold text-ink">{p.name}</div>
                    <div className="text-[12px] font-semibold text-ink/65">{p.role}</div>
                    <div className="mt-0.5 text-[11px] font-medium text-ink/40">{p.model}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="how" className="mx-auto w-full max-w-6xl px-5 pb-16">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-clay">
                What it does
              </p>
              <h2 className="mt-1 text-[26px] font-extrabold tracking-tight text-ink sm:text-[32px]">
                Five jobs of a kirana shop, handled by voice.
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-3 py-1.5 text-[11px] font-extrabold text-ink shadow-[2px_2px_0_0_var(--ink)]">
              <Icon name="sparkle" size={13} /> Hinglish · Hindi · Tamil · 11 languages
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, idx) => (
              <article
                key={f.title}
                className={[
                  "rounded-2xl border-2 border-ink p-5 transition-transform hover:-translate-y-0.5",
                  idx % 3 === 0
                    ? "bg-white shadow-[5px_5px_0_0_var(--ink)]"
                    : idx % 3 === 1
                    ? "bg-cream shadow-[5px_5px_0_0_var(--ink)]"
                    : "bg-[#F3F6EE] shadow-[5px_5px_0_0_var(--ink)]",
                ].join(" ")}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`grid h-11 w-11 place-items-center rounded-2xl border-2 border-ink ${f.tint} text-ink`}
                  >
                    <Icon name={f.icon} size={20} />
                  </span>
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink/35">
                    0{idx + 1}
                  </span>
                </div>
                <h3 className="mt-3 text-[17px] font-extrabold tracking-tight text-ink">
                  {f.title}
                </h3>
                <p className="text-[12px] font-bold text-clay">{f.hindi}</p>
                <p className="mt-2 text-[13px] leading-relaxed text-ink/60">{f.body}</p>
              </article>
            ))}

            <article className="flex flex-col justify-between rounded-2xl border-2 border-ink bg-forest p-5 text-paper shadow-[5px_5px_0_0_var(--ink)]">
              <div>
                <span className="grid h-11 w-11 place-items-center rounded-2xl border-2 border-ink bg-mustard text-ink">
                  <Icon name="phone" size={20} />
                </span>
                <h3 className="mt-3 text-[17px] font-extrabold tracking-tight">Ready to use it for your shop?</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-paper/70">
                  Create your shop account to get your own customer line, live dashboard, khata and
                  stock. Or preview the sample shop first.
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <Link
                  href="/login?mode=signup"
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-ink bg-mustard px-4 py-2.5 text-[13px] font-extrabold text-ink transition-colors hover:bg-[#f6cd67]"
                >
                  Start your shop <Icon name="arrow" size={15} />
                </Link>
                <Link
                  href="/demo"
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/25 px-4 py-2 text-[12px] font-bold text-paper/80 transition-colors hover:bg-white/10 hover:text-paper"
                >
                  Preview sample shop
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* See how it works */}
        <section id="try" className="mx-auto w-full max-w-6xl px-5 pb-20">
          <div className="rounded-[28px] border-2 border-ink bg-[#FDF1CC] p-5 shadow-[6px_6px_0_0_var(--ink)] sm:p-8">
            <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-clay">
                  See how it works
                </p>
                <h2 className="mt-1 text-[26px] font-extrabold tracking-tight text-ink sm:text-[34px]">
                  Ek voice note, teen clicks, order placed.
                </h2>
                <p className="mt-3 max-w-lg text-[14px] leading-relaxed text-ink/65">
                  Everything runs live against the Sarvam API — no mocked replies. Preview the
                  sample shop, or create your own shop account in under a minute.
                </p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <Link
                    href="/demo"
                    className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-ink px-5 py-2.5 text-[13px] font-extrabold text-paper shadow-[3px_3px_0_0_var(--saffron)] transition-all hover:bg-forest active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                  >
                    Preview sample shop <Icon name="arrow" size={15} />
                  </Link>
                  <Link
                    href="/login?mode=signup"
                    className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-5 py-2.5 text-[13px] font-extrabold text-ink shadow-[3px_3px_0_0_var(--ink)] transition-all hover:bg-cream active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                  >
                    Start your shop <Icon name="shop" size={15} />
                  </Link>
                </div>
                <p className="mt-3 text-[12px] font-semibold text-ink/55">
                  Want to see the customer&apos;s side?{" "}
                  <Link href="/chat" className="text-clay underline decoration-dotted underline-offset-2 hover:text-ink">
                    Open the customer line
                  </Link>
                </p>
              </div>

              <ol className="space-y-2.5">
                {[
                  {
                    n: "1",
                    title: "Send the sample Hindi voice note",
                    body: "“भैया, दो किलो आटा और एक दूध भेज दो।” — Saaras transcribes it, 105B starts the order.",
                  },
                  {
                    n: "2",
                    title: "Answer the spoken clarification",
                    body: "Shopline asks “500ml ya 1 litre?” by voice. Tap or speak “1 लीटर वाला”.",
                  },
                  {
                    n: "3",
                    title: "Confirm — “हाँ, भेज दो”",
                    body: "Prism checks the confirmation, the order #1045 drops into the Orders tab, stock decrements, Bulbul speaks the receipt.",
                  },
                  {
                    n: "4",
                    title: "Go further: Tamil order, khata, rate list, ask-store",
                    body: "Send the Tamil note, record a khata entry, snap the sample rate list for Document AI, or ask your store a question.",
                  },
                ].map((s) => (
                  <li
                    key={s.n}
                    className="flex items-start gap-3.5 rounded-2xl border-2 border-ink bg-white p-3.5 shadow-[3px_3px_0_0_var(--ink)]"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-forest text-[13px] font-extrabold text-paper">
                      {s.n}
                    </span>
                    <div>
                      <div className="text-[13.5px] font-extrabold text-ink">{s.title}</div>
                      <div className="mt-0.5 text-[12px] leading-relaxed text-ink/55">{s.body}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t-2 border-ink bg-forest px-5 py-7 text-paper">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink">
              <Icon name="shop" size={17} />
            </span>
            <div>
              <div className="text-[14px] font-extrabold leading-tight">Shopline</div>
              <div className="text-[10.5px] text-paper/55">
                Voice-first order desk for kirana stores
              </div>
            </div>
          </div>
          <div className="text-[11px] font-semibold text-paper/55">
            Built on Sarvam AI · Made for Indian kirana stores
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold text-paper/50">
            {[
              "Saaras",
              "Bulbul",
              "Sarvam 105B",
              "Prism",
              "Sarvam Vision",
              "EmbeddingGemma 2",
              "Gemma 4",
              "Voice Agents",
              "Mayura",
            ].map((p) => (
              <span key={p} className="rounded-full border border-white/15 px-2 py-0.5">
                {p}
              </span>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
