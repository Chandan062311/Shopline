"use client";

import type { AskStoreOutput, KhataParseOutput } from "./assistant";
import type {
  AgentRunResult,
  StockMovement,
  StoreSnapshotPayload,
} from "./store-types";
import type {
  ChatMessage,
  Customer,
  CustomerDetail,
  KhataEntry,
  LangCode,
  Order,
  OrderStatus,
  Product,
  RestockDraftResult,
  TurnResult,
} from "./types";

async function parseJson<T>(res: Response): Promise<T> {
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // ignore
  }
  if (!res.ok) {
    const message =
      (data as { error?: string } | null)?.error || `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export interface SttResponse {
  transcript: string;
  language_code: string;
  language_probability?: number;
  language_info?: unknown;
  raw_transcript?: string;
  cleaned_by?: "dictate" | null;
}

export async function clientStt(
  blob: Blob,
  language?: LangCode | "auto",
  storeSlug?: string
): Promise<SttResponse> {
  const form = new FormData();
  const baseType = (blob.type || "audio/webm").split(";")[0].trim().toLowerCase() || "audio/webm";
  const ext = baseType.includes("mp4")
    ? "m4a"
    : baseType.includes("ogg")
    ? "ogg"
    : baseType.includes("wav")
    ? "wav"
    : baseType.includes("mpeg")
    ? "mp3"
    : "webm";
  // Sarvam rejects parameterised MIME types like "audio/webm;codecs=opus".
  const normalized = new File([blob], `voice-note.${ext}`, { type: baseType });
  form.append("audio", normalized, normalized.name);
  if (language && language !== "auto") form.append("language", language);
  if (storeSlug) form.append("store", storeSlug);
  const res = await fetch("/api/sarvam/stt", { method: "POST", body: form });
  return parseJson<SttResponse>(res);
}

export async function clientTts(
  text: string,
  languageCode: LangCode,
  storeSlug?: string,
  options?: { useVoiceClone?: boolean }
): Promise<string> {
  const res = await fetch("/api/sarvam/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      languageCode,
      store: storeSlug,
      useVoiceClone: Boolean(options?.useVoiceClone),
    }),
  });
  const data = await parseJson<{ audio: string }>(res);
  return data.audio;
}

export async function clientCreateVoiceClone(blob: Blob, consent: boolean): Promise<{
  ok: true;
  voiceCloneReady: boolean;
  voiceCloneLang?: string;
}> {
  const form = new FormData();
  form.append("audio", blob, "shopkeeper-voice.wav");
  form.append("consent", consent ? "true" : "false");
  const res = await fetch("/api/voice-clone", { method: "POST", body: form });
  return parseJson(res);
}

export async function clientDeleteVoiceClone(): Promise<{ ok: true; voiceCloneReady: boolean }> {
  const res = await fetch("/api/voice-clone", { method: "DELETE" });
  return parseJson(res);
}

/* ------------------------------------------------------------------ */
/* Store console (authenticated)                                       */
/* ------------------------------------------------------------------ */

export async function clientGetStoreState(): Promise<StoreSnapshotPayload> {
  const res = await fetch("/api/store/state", { cache: "no-store" });
  return parseJson<StoreSnapshotPayload>(res);
}

export async function clientUpdateStore(
  patch: Partial<{
    name: string;
    ownerLang: LangCode;
    whatsappNumber: string | null;
    whatsappPhoneNumberId: string | null;
    whatsappNotifyNumber: string | null;
    whatsappAccessToken: string | null;
    whatsappAppSecret: string | null;
    rotateVoiceAgentToken: boolean;
    resetDemo: boolean;
  }>
): Promise<StoreSnapshotPayload> {
  const res = await fetch("/api/store/state", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  return parseJson<StoreSnapshotPayload>(res);
}

export async function clientResetDemo(): Promise<StoreSnapshotPayload> {
  const res = await fetch("/api/store/state", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "reset" }),
  });
  return parseJson<StoreSnapshotPayload>(res);
}

export async function clientUpdateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<{ order: Order; notified?: boolean }> {
  const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  return parseJson<{ order: Order }>(res);
}

export async function clientGetCustomers(search = ""): Promise<{
  ok: true;
  customers: Customer[];
}> {
  const query = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
  const res = await fetch(`/api/customers${query}`, { cache: "no-store" });
  return parseJson(res);
}

export async function clientGetCustomerDetail(customerId: string): Promise<{
  ok: true;
  detail: CustomerDetail;
}> {
  const res = await fetch(`/api/customers/${encodeURIComponent(customerId)}`, {
    cache: "no-store",
  });
  return parseJson(res);
}

export async function clientUpdateCustomer(
  customerId: string,
  patch: Partial<{
    name: string;
    notes: string | null;
    tags: string[];
    marketingOptIn: boolean;
  }>
): Promise<{ ok: true; customer: Customer }> {
  const res = await fetch(`/api/customers/${encodeURIComponent(customerId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function clientSendCustomerMessage(
  customerId: string,
  text: string
): Promise<{ ok: true; messageId?: string }> {
  const res = await fetch(`/api/customers/${encodeURIComponent(customerId)}/message`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  return parseJson(res);
}

export async function clientAdjustStock(
  productId: string,
  delta: number,
  opts?: { reason?: string; source?: string }
): Promise<{ product: Product }> {
  const res = await fetch(`/api/products/${encodeURIComponent(productId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ stockDelta: delta, reason: opts?.reason, source: opts?.source }),
  });
  return parseJson<{ product: Product }>(res);
}

export async function clientCreateProduct(input: {
  name: string;
  aliases?: string[];
  unit: string;
  price: number;
  stock: number;
  lowStockAt?: number;
  category?: string;
  expiry?: string;
  barcode?: string;
}): Promise<{ product: Product }> {
  const res = await fetch("/api/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseJson<{ product: Product }>(res);
}

export async function clientUpdateProduct(
  productId: string,
  patch: Partial<{
    name: string;
    aliases: string[];
    unit: string;
    lowStockAt: number;
    barcode: string | null;
    stock: number;
    stockDelta: number;
    price: number;
    category: string;
    expiry: string | null;
    reason: string;
    source: string;
  }>
): Promise<{ product: Product }> {
  const res = await fetch(`/api/products/${encodeURIComponent(productId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  return parseJson<{ product: Product }>(res);
}

export async function clientDeleteProduct(productId: string): Promise<{ deleted: string }> {
  const res = await fetch(`/api/products/${encodeURIComponent(productId)}`, { method: "DELETE" });
  return parseJson<{ deleted: string }>(res);
}

export async function clientStockMovements(limit = 40): Promise<{ movements: StockMovement[] }> {
  const res = await fetch(`/api/products/movements?limit=${limit}`, { cache: "no-store" });
  return parseJson<{ movements: StockMovement[] }>(res);
}

export interface ProductImportRow {
  name: string;
  unit?: string | null;
  stock?: number;
  price?: number;
}

export async function clientImportProducts(rows: ProductImportRow[]): Promise<{
  added: number;
  updated: number;
  products: Product[];
}> {
  const res = await fetch("/api/products/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rows }),
  });
  return parseJson<{ added: number; updated: number; products: Product[] }>(res);
}

export async function clientProductSearch(
  query: string
): Promise<{ products: Product[]; semantic: boolean }> {
  const res = await fetch(`/api/products/search?q=${encodeURIComponent(query)}`, { cache: "no-store" });
  return parseJson<{ products: Product[]; semantic: boolean }>(res);
}

export async function clientAddKhata(entry: {
  customer: string;
  amount: number;
  kind: "credit" | "payment";
  note?: string;
}): Promise<{ entry: KhataEntry }> {
  const res = await fetch("/api/khata", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(entry),
  });
  return parseJson<{ entry: KhataEntry }>(res);
}

export async function clientAskStore(payload: {
  question: string;
  detectedLang?: string | null;
}): Promise<AskStoreOutput> {
  const res = await fetch("/api/store/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<AskStoreOutput>(res);
}

export async function clientKhataParse(payload: {
  message: string;
  detectedLang?: string | null;
}): Promise<KhataParseOutput> {
  const res = await fetch("/api/khata/parse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<KhataParseOutput>(res);
}

export async function clientKhataReminder(payload: {
  customer: string;
  amount: number;
  balance?: number;
  lang: LangCode;
}): Promise<{ message: string; lang: LangCode }> {
  const res = await fetch("/api/khata/reminder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<{ message: string; lang: LangCode }>(res);
}

export async function clientRestockDraft(payload: {
  items?: { name: string; unit: string; stock: number; lowStockAt: number }[];
  supplierName?: string;
  supplierLang: LangCode;
}): Promise<RestockDraftResult> {
  const res = await fetch("/api/restock/draft", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<RestockDraftResult>(res);
}

/* ------------------------------------------------------------------ */
/* Vision — Gemma 4 product photo scan                                 */
/* ------------------------------------------------------------------ */

export interface VisionScanItem {
  name: string;
  unit: string;
  price: number;
  stock: number;
  category: string;
  aliases: string[];
  brand?: string;
  priceVisible?: boolean;
}

export async function clientVisionProduct(file: File): Promise<{ item: VisionScanItem }> {
  const form = new FormData();
  form.append("image", file, file.name || "product.jpg");
  const res = await fetch("/api/vision/product", { method: "POST", body: form });
  return parseJson<{ item: VisionScanItem }>(res);
}

/* ------------------------------------------------------------------ */
/* Public customer line (visitor-scoped)                               */
/* ------------------------------------------------------------------ */

export interface ChatSessionResponse {
  ok: true;
  conversationId: string;
  store: { id: string; slug: string; name: string; ownerLang: LangCode };
  messages: ChatMessage[];
  orders: Order[];
  productCount?: number;
  draft: unknown;
  suggestions: string[];
  customerName: string;
  customerLang: LangCode;
}

export async function clientChatSession(storeSlug: string): Promise<ChatSessionResponse> {
  const res = await fetch(`/api/chat/session?store=${encodeURIComponent(storeSlug)}`, {
    cache: "no-store",
  });
  return parseJson<ChatSessionResponse>(res);
}

export interface ChatTurnResponse {
  ok: true;
  turn: TurnResult;
  customerMessage: ChatMessage;
  shopMessage: ChatMessage;
  orderCardMessage?: ChatMessage;
  order?: Order;
  conversationId: string;
  customerLang: LangCode;
  store: { id: string; slug: string; name: string; ownerLang: LangCode };
}

export async function clientChatTurn(payload: {
  store: string;
  message: string;
  detectedLang?: string | null;
  kind?: "text" | "voice";
  customerLang?: LangCode;
}): Promise<ChatTurnResponse> {
  const res = await fetch("/api/chat/turn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<ChatTurnResponse>(res);
}

export async function clientChatReset(store: string): Promise<void> {
  const res = await fetch("/api/chat/reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ store }),
  });
  await parseJson<{ ok: true }>(res);
}

/* ------------------------------------------------------------------ */
/* WhatsApp simulator (authenticated)                                  */
/* ------------------------------------------------------------------ */

export async function clientWhatsAppSimulate(payload: {
  message: string;
  phone?: string;
  name?: string;
}): Promise<{
  ok: true;
  reply: string;
  replyLang: LangCode;
  action: string;
  suggestions: string[];
  order?: Order;
}> {
  const res = await fetch("/api/whatsapp/simulate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function clientWhatsAppCheck(): Promise<{
  ok: true;
  result: {
    ok: boolean;
    phoneNumber?: string;
    verifiedName?: string;
    qualityRating?: string;
    error?: string;
    code?: number;
    status?: number;
  };
  checks: Record<string, boolean | string | null>;
}> {
  const res = await fetch("/api/whatsapp/check", { method: "POST" });
  return parseJson(res);
}

export async function clientVoiceAgentSimulate(payload: {
  message: string;
  phone?: string;
  name?: string;
}): Promise<{
  ok: true;
  reply: string;
  replyLang: LangCode;
  action: string;
  suggestions: string[];
  order?: Order;
}> {
  const res = await fetch("/api/voice-agents/simulate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function clientRunAgent(payload: {
  task: string;
  prompt?: string;
}): Promise<AgentRunResult & { ok: true }> {
  const res = await fetch("/api/agents/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<AgentRunResult & { ok: true }>(res);
}

/* ------------------------------------------------------------------ */
/* Document AI (Sarvam Vision)                                         */
/* ------------------------------------------------------------------ */

export interface DocAiExtractStart {
  jobId: string;
  status: string;
}

export async function clientDocAiExtract(file: File, language = "en-IN"): Promise<DocAiExtractStart> {
  const form = new FormData();
  form.append("document", file, file.name || "document.png");
  form.append("language", language);
  const res = await fetch("/api/docai/extract", { method: "POST", body: form });
  return parseJson<DocAiExtractStart>(res);
}

export interface DocAiStatusResponse {
  jobId: string;
  status: string;
  terminal: boolean;
  usage?: Record<string, unknown>;
  result?: {
    document_kind?: string | null;
    supplier_name?: string | null;
    items?: {
      name?: string;
      quantity?: number | null;
      unit?: string | null;
      rate?: number | null;
      amount?: number | null;
    }[];
    total_amount?: number | null;
  };
  annotations?: unknown;
}

export async function clientDocAiStatus(jobId: string): Promise<DocAiStatusResponse> {
  const res = await fetch(`/api/docai/status?jobId=${encodeURIComponent(jobId)}`, {
    cache: "no-store",
  });
  return parseJson<DocAiStatusResponse>(res);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read audio"));
    reader.readAsDataURL(blob);
  });
}
