import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StoreConsole } from "@/components/StoreConsole";
import { getAuth } from "@/lib/auth";
import { getStoreSnapshot } from "@/lib/repo";
import { StoreProvider } from "@/lib/store-context";
import type { StoreSnapshotPayload } from "@/lib/store-types";

export const instant = false;

export const metadata: Metadata = {
  title: "Shop console — Shopline",
  description:
    "The shopkeeper's voice-first console: orders, khata/udhaar, stock from Document AI, restock drafts and Ask-your-store.",
};

export default async function StorePage() {
  const auth = await getAuth();
  if (!auth) redirect("/login");

  const snapshot = await getStoreSnapshot(auth.store);
  const hasToken = snapshot.store.whatsappAccessTokenSet || Boolean(process.env.WHATSAPP_ACCESS_TOKEN);
  const hasPhoneId = Boolean(
    snapshot.store.whatsappPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID
  );
  const initial: StoreSnapshotPayload = {
    ok: true,
    store: snapshot.store,
    products: snapshot.products,
    orders: snapshot.orders,
    khata: snapshot.khata,
    user: auth.user,
    whatsappConfigured: Boolean(hasToken && hasPhoneId),
    whatsappAccessTokenSet: snapshot.store.whatsappAccessTokenSet,
    whatsappAppSecretSet: snapshot.store.whatsappAppSecretSet,
    whatsappEnvFallback: Boolean(
      process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    ),
    whatsappWebhookVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN || "",
    whatsappWebhookVerifyConfigured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
  };

  return (
    <StoreProvider initial={initial}>
      <StoreConsole />
    </StoreProvider>
  );
}
