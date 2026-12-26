import type { Metadata } from "next";
import { CustomerLineShell } from "@/components/CustomerLineShell";
import { ensureDemoStore, getStoreBySlug } from "@/lib/repo";

export const instant = false;

export const metadata: Metadata = {
  title: "Customer line — Shopline",
  description:
    "Order your kirana by voice note in Hindi, English, Hinglish or Tamil — Shopline understands, asks questions and sends a structured order to the shop.",
};

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ store?: string }>;
}) {
  const params = await searchParams;
  const slug = (params.store || "demo").trim();
  let store = await getStoreBySlug(slug);
  if (!store && slug === "demo") store = (await ensureDemoStore()).store;
  return <CustomerLineShell storeSlug={store?.slug || "demo"} />;
}
