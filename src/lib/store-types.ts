import type { KhataEntry, LangCode, Order, OrderStatus, Product } from "./types";

export interface StoreInfo {
  id: string;
  slug: string;
  name: string;
  ownerLang: LangCode;
  nextOrderNo?: number;
  whatsappNumber?: string | null;
  whatsappPhoneNumberId?: string | null;
  whatsappNotifyNumber?: string | null;
  whatsappAccessTokenSet?: boolean;
  whatsappAppSecretSet?: boolean;
  voiceAgentToken?: string | null;
  voiceCloneReady?: boolean;
  voiceCloneLang?: string | null;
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
  whatsappAccessTokenSet?: boolean;
  whatsappAppSecretSet?: boolean;
  whatsappEnvFallback?: boolean;
  whatsappWebhookVerifyToken?: string;
  whatsappWebhookVerifyConfigured?: boolean;
  voiceCloneReady?: boolean;
  voiceCloneLang?: string | null;
  sharedWhatsApp?: {
    configured: boolean;
    number: string | null;
    numberConfigured: boolean;
    accessTokenConfigured: boolean;
    appSecretConfigured: boolean;
    shopCode: string;
  };
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  delta: number;
  reason: string;
  source: string;
  createdAt: number;
}

export interface AgentStep {
  label: string;
  detail: string;
}

export interface AgentAction {
  type: "restock" | "khata_reminder" | "order_status" | "info";
  title: string;
  detail: string;
  orderId?: string;
  nextStatus?: OrderStatus;
  customer?: string;
  amount?: number;
  reminder?: string;
  translated?: string;
}

export interface AgentRunResult {
  task: string;
  headline: string;
  summary: string;
  replyLang: LangCode;
  steps: AgentStep[];
  actions: AgentAction[];
  coworkBrief: string;
  generatedAt: number;
}
