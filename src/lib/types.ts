export type LangCode =
  | "hi-IN"
  | "en-IN"
  | "ta-IN"
  | "te-IN"
  | "kn-IN"
  | "mr-IN"
  | "bn-IN"
  | "gu-IN"
  | "pa-IN"
  | "ml-IN"
  | "od-IN";

export type Unit = "kg" | "g" | "L" | "ml" | "pcs" | "pack" | "dozen";

export interface Product {
  id: string;
  name: string;
  aliases: string[];
  unit: Unit;
  price: number;
  stock: number;
  lowStockAt: number;
  category: string;
  expiry?: string;
  barcode?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  total: number;
  raw?: string;
}

export type OrderStatus =
  | "confirmed"
  | "packing"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export interface PrismSignals {
  available: boolean;
  intent?: string;
  intentConfidence?: number;
  needsClarification?: number;
  isConfirmation?: number;
}

export interface Order {
  id: string;
  code: string;
  customerName: string;
  customerPhone?: string;
  customerLang: LangCode;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  notes?: string;
  customerText?: string;
  shopNote?: string;
  prism?: PrismSignals;
  channel?: "web" | "whatsapp" | "call" | "demo" | string;
  createdAt: number;
}

export interface DraftItem {
  productId: string;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  total: number;
  raw?: string;
}

export interface DraftPending {
  kind: "choose_product" | "qty" | "stock" | "unknown" | "confirm";
  raw?: string;
  productId?: string;
  candidateIds?: string[];
  wantedQty?: number;
}

export interface ChatDraft {
  items: DraftItem[];
  awaitingConfirmation?: boolean;
  pending?: DraftPending | null;
  customerName?: string;
  notes?: string;
}

export interface OrderDraft {
  items: DraftItem[];
  total: number;
  customerName: string;
  notes?: string;
  customerText?: string;
  sourceLang?: LangCode;
  shopNote?: string;
  prism?: PrismSignals;
}

export interface TurnResult {
  action: "clarify" | "confirm_order" | "placed" | "chat" | "cancelled";
  reply: string;
  replyLang: LangCode;
  draft: ChatDraft | null;
  suggestions: string[];
  prism: PrismSignals;
  shopNote?: string;
  order?: OrderDraft;
}

export interface ChatMessage {
  id: string;
  role: "customer" | "shop";
  kind: "text" | "voice" | "order_card" | "system";
  text: string;
  audio?: string;
  lang?: LangCode;
  ts: number;
  orderId?: string;
  prism?: PrismSignals;
}

export interface KhataEntry {
  id: string;
  customer: string;
  amount: number;
  kind: "credit" | "payment";
  note?: string;
  createdAt: number;
}

export interface StoreState {
  version: number;
  store: {
    name: string;
    ownerLang: LangCode;
  };
  products: Product[];
  orders: Order[];
  khata: KhataEntry[];
  chat: {
    customerName: string;
    customerLang: LangCode;
    messages: ChatMessage[];
    draft: ChatDraft | null;
  };
  seq: {
    order: number;
    khata: number;
    msg: number;
  };
}

export interface ExtractItem {
  name: string;
  quantity: number | null;
  unit: string | null;
  rate: number | null;
  amount: number | null;
}

export interface ExtractResult {
  document_kind: string | null;
  supplier_name: string | null;
  items: ExtractItem[];
  total_amount: number | null;
}

export interface ExtractConfidence {
  [key: string]: unknown;
  confidence?: number;
}

export interface AskStoreResult {
  answer: string;
  replyLang: LangCode;
  prism?: PrismSignals;
}

export interface KhataParseResult {
  customer: string;
  amount: number;
  kind: "credit" | "payment";
  note?: string;
  reply: string;
  confident: boolean;
}

export interface RestockDraftResult {
  message: string;
  translated?: string;
  supplierLang: LangCode;
  items: { name: string; orderQty: number; unit: string }[];
}

export interface Customer {
  id: string;
  phone: string;
  name: string;
  whatsappName?: string;
  lang?: LangCode;
  channel: string;
  notes?: string;
  tags: string[];
  marketingOptIn: boolean;
  createdAt: number;
  lastContactAt: number;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt?: number;
  lastOrderCode?: string;
  pendingKhata: number;
}

export interface CustomerDetail {
  customer: Customer;
  orders: Order[];
  khata: KhataEntry[];
  messages: ChatMessage[];
}
