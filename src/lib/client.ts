"use client";

import type { AskStoreOutput, KhataParseOutput, SanitizedStoreState } from "./assistant";
import type {
  ChatDraft,
  LangCode,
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
}

export async function clientStt(blob: Blob, language?: LangCode | "auto"): Promise<SttResponse> {
  const form = new FormData();
  const ext = blob.type.includes("mp4")
    ? "m4a"
    : blob.type.includes("ogg")
    ? "ogg"
    : blob.type.includes("wav")
    ? "wav"
    : "webm";
  form.append("audio", blob, `voice-note.${ext}`);
  if (language && language !== "auto") form.append("language", language);
  const res = await fetch("/api/sarvam/stt", { method: "POST", body: form });
  return parseJson<SttResponse>(res);
}

export async function clientTts(text: string, languageCode: LangCode): Promise<string> {
  const res = await fetch("/api/sarvam/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, languageCode }),
  });
  const data = await parseJson<{ audio: string }>(res);
  return data.audio;
}

export async function clientOrderTurn(payload: {
  message: string;
  detectedLang?: string | null;
  customerLang: LangCode;
  draft?: ChatDraft | null;
  catalog: Product[];
  customerName?: string;
  history?: { from: "customer" | "shop"; text: string }[];
  lastShopMessage?: string;
  ownerLang?: LangCode;
  nextOrderCode?: string;
}): Promise<TurnResult> {
  const res = await fetch("/api/order/turn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<TurnResult>(res);
}

export async function clientAskStore(payload: {
  question: string;
  detectedLang?: string | null;
  state: SanitizedStoreState;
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
  ownerLang: LangCode;
  detectedLang?: string | null;
  knownCustomers: { customer: string; balance: number }[];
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
  storeName: string;
}): Promise<{ message: string; lang: LangCode }> {
  const res = await fetch("/api/khata/reminder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<{ message: string; lang: LangCode }>(res);
}

export async function clientRestockDraft(payload: {
  items: { name: string; unit: string; stock: number; lowStockAt: number }[];
  supplierName?: string;
  supplierLang: LangCode;
  ownerLang: LangCode;
  storeName: string;
}): Promise<RestockDraftResult> {
  const res = await fetch("/api/restock/draft", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<RestockDraftResult>(res);
}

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
    items?: { name?: string; quantity?: number | null; unit?: string | null; rate?: number | null; amount?: number | null }[];
    total_amount?: number | null;
  };
  annotations?: unknown;
}

export async function clientDocAiStatus(jobId: string): Promise<DocAiStatusResponse> {
  const res = await fetch(`/api/docai/status?jobId=${encodeURIComponent(jobId)}`);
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
