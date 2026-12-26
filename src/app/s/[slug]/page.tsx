import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CustomerLineShell } from "@/components/CustomerLineShell";
import { ensureDemoStore, getStoreBySlug } from "@/lib/repo";

export const instant = false;

export const metadata: Metadata = {
  title: "Order from your shop — Shopline",
  description:
    "Send a voice note or text to this shop. Shopline understands your language, clarifies items and lands a structured order on the shopkeeper's dashboard.",
};

export default async function StoreChatPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let store = await getStoreBySlug(slug);
  if (!store && slug === "demo") store = (await ensureDemoStore()).store;
  if (!store) notFound();
  return <CustomerLineShell storeSlug={store.slug} />;
}
