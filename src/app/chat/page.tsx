import type { Metadata } from "next";
import Link from "next/link";
import { CustomerChat } from "@/components/CustomerChat";
import { Icon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Customer line — Shopline",
  description:
    "Order your kirana by voice note in Hindi, English, Hinglish or Tamil — Shopline understands, asks questions and sends a structured order to the shop.",
};

export default function ChatPage() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center bg-paper px-3 py-4 sm:py-5">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b from-[#FBEFD9] to-transparent opacity-80" />
      <header className="relative z-10 mb-3 flex w-full max-w-[420px] items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink shadow-[2px_2px_0_0_var(--ink)]">
            <Icon name="shop" size={18} />
          </span>
          <span>
            <span className="block text-[15px] font-extrabold leading-none tracking-tight text-ink">
              Shopline
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
              Customer line
            </span>
          </span>
        </Link>
        <Link
          href="/store"
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-white px-3 py-1.5 text-[11.5px] font-bold text-ink shadow-[2px_2px_0_0_var(--ink)] transition-colors hover:bg-cream"
        >
          Shop console <Icon name="arrow" size={13} />
        </Link>
      </header>

      <div className="relative z-10 h-[min(820px,calc(100dvh-136px))] min-h-[560px] w-full max-w-[420px]">
        <CustomerChat />
      </div>

      <p className="relative z-10 mt-3 text-center text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink/35">
        Saaras v4 · Sarvam 105B · Sarvam Prism · Bulbul v4 · Mayura
      </p>
    </div>
  );
}
