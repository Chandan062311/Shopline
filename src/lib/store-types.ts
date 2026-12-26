import type { KhataEntry, LangCode, Order, Product } from "./types";

export interface StoreInfo {
  id: string;
  slug: string;
  name: string;
  ownerLang: LangCode;
  nextOrderNo?: number;
  whatsappNumber?: string | null;
  whatsappPhoneNumberId?: string | null;
  whatsappNotifyNumber?: string | null;
}

export interface StoreUser {
  id: string;
  email: string;
  name: string;
}

export interface StoreSnapshotPayload {
  ok?: boolean;
  store: StoreInfo;
  products: Product[];
  orders: Order[];
  khata: KhataEntry[];
  user: StoreUser;
  whatsappConfigured?: boolean;
  whatsappWebhookVerifyConfigured?: boolean;
}
