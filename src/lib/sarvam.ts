import { getLang, isSupportedLang } from "./language";
import type { LangCode, PrismSignals } from "./types";

const SARVAM_BASE = "https://api.sarvam.ai";

export class SarvamError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 500, code?: string) {
    super(message);
    this.name = "SarvamError";
    this.status = status;
    this.code = code;
  }
}

function apiKey(): string {
  const key = process.env.SARVAM_API_KEY;
  if (!key) {
    throw new SarvamError("SARVAM_API_KEY is not configured on the server.", 500, "missing_api_key");
  }
  return key;
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  return { "api-subscription-key": apiKey(), ...extra };
}

async function readError(res: Response): Promise<{ message: string; code?: string }> {
  try {
    const data = (await res.json()) as {
      error?: { message?: string; code?: string };
      detail?: string;
      message?: string;
    };
    const message =
      data.error?.message || data.message || data.detail || `Sarvam request failed (${res.status})`;
    return { message, code: data.error?.code };
  } catch {
    return { message: `Sarvam request failed (${res.status})` };
  }
}

async function sarvamFetch(path: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${SARVAM_BASE}${path}`, { cache: "no-store", ...init });
  } catch (err) {
    throw new SarvamError(
      `Could not reach Sarvam API: ${err instanceof Error ? err.message : "network error"}`,
      502,
      "network_error"
    );
  }
  if (!res.ok) {
    const { message, code } = await readError(res);
    throw new SarvamError(message, res.status, code);
  }
  return res;
}

/* ------------------------------------------------------------------ */
/* Saaras v4 — Speech to text                                          */
/* ------------------------------------------------------------------ */

export interface SttResult {
  transcript: string;
  language_code: string;
  language_probability?: number;
  request_id?: string;
}

export async function speechToText(audio: File, languageCode?: string): Promise<SttResult> {
  const form = new FormData();
  form.append("file", audio, audio.name || "voice-note.webm");
  form.append("model", "saaras:v4");
  form.append("mode", "transcribe");
  if (languageCode && languageCode !== "auto") {
    form.append("language_code", languageCode);
  }
  const res = await sarvamFetch("/speech-to-text", {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  return (await res.json()) as SttResult;
}

/* ------------------------------------------------------------------ */
/* Bulbul v4 Flash — Text to speech                                    */
/* ------------------------------------------------------------------ */

export interface TtsResult {
  audio: string;
  requestId?: string;
}

export async function textToSpeech({
  text,
  languageCode,
  speaker,
}: {
  text: string;
  languageCode: LangCode;
  speaker?: string;
}): Promise<TtsResult> {
  const clean = text.trim().slice(0, 2400);
  if (!clean) throw new SarvamError("No text to speak.", 400, "empty_text");

  const lang = getLang(languageCode);
  const body = {
    text: clean,
    language_code: lang.code,
    model: "bulbul:v4-flash",
    speaker: speaker || lang.speaker,
    output_audio_codec: "mp3",
    speech_sample_rate: 22050,
  };

  const res = await sarvamFetch("/text-to-speech", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as { audios?: string[]; request_id?: string };
  const b64 = data.audios?.[0];
  if (!b64) throw new SarvamError("Text to speech returned no audio.", 502, "empty_audio");
  return { audio: `data:audio/mpeg;base64,${b64}`, requestId: data.request_id };
}

/* ------------------------------------------------------------------ */
/* Translate — Mayura / Sarvam Translate                               */
/* ------------------------------------------------------------------ */

export interface TranslateResult {
  translated_text: string;
  source_language_code?: string;
}

export async function translateText({
  text,
  sourceLanguageCode = "auto",
  targetLanguageCode,
  speakerGender,
}: {
  text: string;
  sourceLanguageCode?: string;
  targetLanguageCode: string;
  speakerGender?: "Male" | "Female";
}): Promise<TranslateResult> {
  const body: Record<string, unknown> = {
    input: text,
    source_language_code: sourceLanguageCode,
    target_language_code: targetLanguageCode,
  };
  if (speakerGender) body.speaker_gender = speakerGender;

  const res = await sarvamFetch("/translate", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  return (await res.json()) as TranslateResult;
}

/* ------------------------------------------------------------------ */
/* Sarvam 105B — Chat completions (v2)                                 */
/* ------------------------------------------------------------------ */

interface ChatMessageInput {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatOptions {
  system: string;
  user: string;
  maxTokens?: number;
  temperature?: number;
}

async function chatCompletion(
  messages: ChatMessageInput[],
  {
    maxTokens = 600,
    temperature = 0.2,
    responseFormat,
    model = "sarvam-105b",
  }: {
    maxTokens?: number;
    temperature?: number;
    responseFormat?: Record<string, unknown>;
    model?: string;
  }
): Promise<string> {
  const body: Record<string, unknown> = {
    model,
    messages,
    max_tokens: maxTokens,
    temperature,
    reasoning_effort: "none",
  };
  if (responseFormat) body.response_format = responseFormat;

  const res = await sarvamFetch("/v2/chat/completions", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new SarvamError("Sarvam 105B returned an empty reply.", 502, "empty_completion");
  return content;
}

export async function chatText({
  system,
  user,
  maxTokens = 500,
  temperature = 0.3,
}: ChatOptions): Promise<string> {
  return chatCompletion(
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    { maxTokens, temperature }
  );
}

function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(withoutFence);
  } catch {
    const start = withoutFence.indexOf("{");
    const end = withoutFence.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(withoutFence.slice(start, end + 1));
    }
    throw new Error("Model response was not valid JSON");
  }
}

export async function chatJson<T>({
  system,
  user,
  schemaName,
  schema,
  maxTokens = 900,
  temperature = 0.1,
}: ChatOptions & {
  schemaName: string;
  schema: Record<string, unknown>;
}): Promise<T> {
  const messages: ChatMessageInput[] = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];

  // 1) Preferred path: strict Structured Outputs.
  try {
    const raw = await chatCompletion(messages, {
      maxTokens,
      temperature,
      responseFormat: {
        type: "json_schema",
        json_schema: {
          name: schemaName,
          strict: true,
          schema,
        },
      },
    });
    try {
      return extractJson(raw) as T;
    } catch (parseErr) {
      console.error(
        `[sarvam] structured JSON parse failed for ${schemaName}:`,
        raw.slice(0, 400),
        parseErr instanceof Error ? parseErr.message : parseErr
      );
    }
  } catch (err) {
    if (!(err instanceof SarvamError) || err.status !== 400) throw err;
  }

  // 2) Fallback: JSON mode with the schema described in the system prompt.
  const raw = await chatCompletion(
    [
      { role: "system", content: `${system}\n\nReturn ONLY a JSON object that matches this JSON Schema:\n${JSON.stringify(schema)}` },
      { role: "user", content: user },
    ],
    {
      maxTokens,
      temperature,
      responseFormat: { type: "json_object" },
    }
  );
  try {
    return extractJson(raw) as T;
  } catch (parseErr) {
    console.error(
      `[sarvam] JSON-mode parse failed for ${schemaName}:`,
      raw.slice(0, 400),
      parseErr instanceof Error ? parseErr.message : parseErr
    );
    throw new SarvamError("Sarvam 105B did not return valid JSON.", 502, "invalid_json");
  }
}

/* ------------------------------------------------------------------ */
/* Sarvam Prism — Decisions API                                        */
/* ------------------------------------------------------------------ */

export type PrismQuestion =
  | {
      type: "noul";
      instructions?: string;
      criteria?: { true?: string; false?: string };
    }
  | {
      type: "choice";
      instructions?: string;
      criteria: Record<string, string>;
    }
  | {
      type: "score";
      instructions?: string;
      criteria: string[];
    };

export interface PrismAnswer {
  type: "noul" | "choice" | "score";
  noul?: number;
  choice?: string;
  confidence?: number;
  probabilities?: Record<string, number>;
}

export type PrismAnswerMap = Record<string, PrismAnswer>;

export async function askPrism(
  state: unknown,
  questions: Record<string, PrismQuestion>
): Promise<PrismAnswerMap> {
  const res = await sarvamFetch("/v2/systemone", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      model: "sarvam-prism",
      state,
      questions,
    }),
  });
  const data = (await res.json()) as { answers?: PrismAnswerMap };
  return data.answers ?? {};
}

export function toPrismSignals(answers: PrismAnswerMap | null): PrismSignals {
  if (!answers) return { available: false };
  const intent = answers.intent;
  const noul = answers.needs_clarification;
  const confirm = answers.is_confirmation;
  const signals: PrismSignals = { available: true };
  if (intent?.type === "choice") {
    signals.intent = intent.choice;
    signals.intentConfidence =
      intent.probabilities?.[intent.choice ?? ""] ?? intent.confidence;
  }
  if (noul?.type === "noul") signals.needsClarification = noul.noul;
  if (confirm?.type === "noul") signals.isConfirmation = confirm.noul;
  return signals;
}

/* ------------------------------------------------------------------ */
/* Sarvam Vision — Document AI (Extract)                               */
/* ------------------------------------------------------------------ */

const SHOP_DOC_SCHEMA = {
  type: "object",
  properties: {
    document_kind: {
      type: "string",
      description: "Kind of document: price_list, supplier_invoice, or other",
    },
    supplier_name: {
      type: "string",
      description: "Business or supplier name printed on the document, or empty",
    },
    items: {
      type: "array",
      description: "Every product row listed on the document",
      items: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description:
              "Product name exactly as printed, keeping pack size inside the name, for example Glucon-D 200g, Maggi Noodles 70g, Sona Masuri Rice loose",
          },
          quantity: {
            type: "number",
            description:
              "Only the ordered quantity printed in a dedicated quantity column on an invoice or bill. NEVER use pack size text inside the product name (like 200g or 500ml). Leave null on a price list.",
          },
          unit: {
            type: "string",
            description:
              "Selling/billing unit from the document's Unit column: pack, kg, g, L, ml, pcs, dozen. If the Unit column says pack, use pack even when the item name contains 200g or 500ml.",
          },
          rate: {
            type: "number",
            description: "Rate or selling price per unit in INR",
          },
          amount: {
            type: "number",
            description: "Row total amount in INR, only if printed on an invoice/bill",
          },
        },
        required: ["name"],
      },
    },
    total_amount: {
      type: "number",
      description: "Grand total amount in INR, only if printed on the document",
    },
  },
  required: ["document_kind", "items"],
};

const SHOP_DOC_INSTRUCTIONS = `This is a small Indian kirana shop document: either a selling PRICE LIST or a SUPPLIER INVOICE/BILL.
- For a price list: use the Unit column as unit (pack, kg, pcs, L, dozen). Do NOT set quantity from pack sizes printed inside the item name (200g, 500ml, 70g). Leave quantity null unless a dedicated quantity column is printed.
- Keep the full item name as printed, including pack sizes, e.g. "Glucon-D 200g", "Britannia Good Day 200g".
- rate is the price in the Rate column (INR per unit).
- For a supplier invoice: quantity is the ordered quantity from the quantity column, rate is per-unit cost, amount is the row total.
- Return every product row; do not skip rows.`;

export async function docAiExtract(file: File, language = "en-IN"): Promise<{ job_id: string; status: string }> {
  const form = new FormData();
  form.append("file", file, file.name || "document.png");
  form.append("schema", JSON.stringify(SHOP_DOC_SCHEMA));
  form.append("instructions", SHOP_DOC_INSTRUCTIONS);
  form.append("language", language);
  form.append("output_format", "json");
  form.append("mode", "basic");

  const res = await sarvamFetch("/doc-ai/v1/job/extract", {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  const data = (await res.json()) as { job_id: string; status: string };
  return data;
}

export interface DocAiStatus {
  job_id: string;
  status: "pending" | "running" | "completed" | "partially_completed" | "failed" | "rejected" | string;
  usage?: {
    pages_total?: number;
    pages_processed?: number;
    pages_succeeded?: number;
    pages_failed?: number;
  };
  documents?: { filename?: string; status?: string; language?: string }[];
}

export async function docAiStatus(jobId: string): Promise<DocAiStatus> {
  const res = await sarvamFetch(`/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`, {
    method: "GET",
    headers: authHeaders(),
  });
  return (await res.json()) as DocAiStatus;
}

export interface DocAiResults {
  job_id: string;
  status: string;
  result: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  usage?: Record<string, unknown>;
}

export async function docAiResults(jobId: string): Promise<DocAiResults> {
  const res = await sarvamFetch(`/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`, {
    method: "GET",
    headers: authHeaders({ Accept: "application/json" }),
  });
  return (await res.json()) as DocAiResults;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function normalizeLangCode(code: string | null | undefined, fallback: LangCode = "hi-IN"): LangCode {
  if (isSupportedLang(code)) return code;
  return getLang(code ?? fallback).code;
}

export function errorResponse(err: unknown): Response {
  if (err instanceof SarvamError) {
    return Response.json({ error: err.message, code: err.code }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : "Something went wrong";
  return Response.json({ error: message }, { status: 500 });
}
