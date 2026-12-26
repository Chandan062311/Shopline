import type { Metadata } from "next";
import { StoreConsole } from "@/components/StoreConsole";

export const metadata: Metadata = {
  title: "Shop console — Shopline",
  description:
    "The shopkeeper's voice-first console: orders, khata/udhaar, stock from Document AI, restock drafts and Ask-your-store.",
};

export default function StorePage() {
  return <StoreConsole />;
}
