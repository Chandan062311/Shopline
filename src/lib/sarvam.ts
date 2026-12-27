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

const STT_ALLOWED_MIME = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mpeg3",
  "audio/x-mpeg-3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/pcm_s16le",
  "audio/l16",
  "audio/raw",
  "application/octet-stream",
  "audio/aac",
  "audio/x-aac",
  "audio/aiff",
  "audio/x-aiff",
  "audio/ogg",
  "audio/opus",
  "audio/flac",
  "audio/x-flac",
  "audio/mp4",
  "audio/x-m4a",
  "audio/amr",
  "audio/x-ms-wma",
  "audio/webm",
  "video/webm",
]);

function normalizeSttFile(audio: File): { blob: Blob; name: string; mime: string } {
  const raw = (audio.type || "").split(";")[0].trim().toLowerCase();
  const name = (audio.name || "").toLowerCase();
  let mime = raw;
  if (!mime || !STT_ALLOWED_MIME.has(mime)) {
    if (name.endsWith(".mp3")) mime = "audio/mpeg";
    else if (name.endsWith(".wav")) mime = "audio/wav";
    else if (name.endsWith(".ogg") || name.endsWith(".opus")) mime = "audio/ogg";
    else if (name.endsWith(".m4a") || name.endsWith(".mp4")) mime = "audio/mp4";
    else if (name.endsWith(".aac")) mime = "audio/aac";
    else if (name.endsWith(".flac")) mime = "audio/flac";
    else if (name.endsWith(".amr")) mime = "audio/amr";
    else mime = "audio/webm";
  }
  const ext =
    mime === "audio/mpeg" || mime === "audio/mp3"
      ? "mp3"
      : mime === "audio/wav"
      ? "wav"
      : mime === "audio/ogg" || mime === "audio/opus"
      ? "ogg"
      : mime === "audio/mp4"
      ? "m4a"
      : mime === "audio/aac"
      ? "aac"
      : mime === "audio/flac"
      ? "flac"
      : mime === "audio/amr"
      ? "amr"
      : "webm";
  const cleanName = (audio.name || `voice-note.${ext}`).replace(/[^a-zA-Z0-9._-]/g, "_");
  const finalName = cleanName.includes(".") ? cleanName : `voice-note.${ext}`;
  return {
    blob: new Blob([audio], { type: mime }),
    name: finalName,
    mime,
  };
}

export async function speechToText(audio: File, languageCode?: string): Promise<SttResult> {
  const normalized = normalizeSttFile(audio);
  const form = new FormData();
  form.append("file", normalized.blob, normalized.name);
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
/* Dictate — clean, finished text from speech                          */
/* ------------------------------------------------------------------ */

export interface DictateResult {
  text: string;
  transcript?: string;
  degraded?: string | null;
  corrections?: { heard?: string; wrote?: string; source?: string }[];
  language_code?: string;
  usage?: { audio_duration_s?: number; words?: number };
}

function dictateLanguageCode(code?: string | null): string {
  if (!code || code === "auto") return "auto";
  if (code === "od-IN" || code === "or") return "or-IN";
  return code;
}

export async function dictateSpeech(
  audio: File,
  options?: {
    languageCode?: string | null;
    vocabulary?: string[];
    mode?: "codemix" | "transcribe" | "translit" | "verbatim";
  }
): Promise<DictateResult> {
  const normalized = normalizeSttFile(audio);
  const form = new FormData();
  form.append("file", normalized.blob, normalized.name);
  form.append("language_code", dictateLanguageCode(options?.languageCode));
  if (options?.mode) form.append("mode", options.mode);
  if (options?.vocabulary?.length) {
    const seen = new Set<string>();
    const vocab = options.vocabulary
      .map((word) => word.trim())
      .filter((word) => {
        if (!word) return false;
        const key = word.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 80)
      .map((word) => ({ word }));
    if (vocab.length > 0) form.append("vocabulary", JSON.stringify(vocab));
  }
  const res = await sarvamFetch("/v2/dictate", {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  return (await res.json()) as DictateResult;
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
/* Content Studio — Instant voice cloning                              */
/* ------------------------------------------------------------------ */

function voiceCloneLanguage(code?: string | null): string {
  if (!code) return "hi-IN";
  if (code === "od-IN") return "or-IN";
  return code;
}

export async function createClonedVoice({
  file,
  name,
  languageCode,
}: {
  file: File;
  name: string;
  languageCode?: string | null;
}): Promise<{ voiceId: string; referenceText?: string }> {
  const normalized = normalizeSttFile(file);
  const form = new FormData();
  form.append("file", normalized.blob, normalized.name);
  form.append("name", name.trim().slice(0, 80) || "Shopline shopkeeper voice");
  form.append("language", voiceCloneLanguage(languageCode));
  form.append("remove_background_noise", "true");
  const res = await sarvamFetch("/voices/create", {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  const data = (await res.json()) as {
    data?: { voice_id?: string; reference_text?: string; id?: string };
    voice_id?: string;
    id?: string;
  };
  const voiceId = data.data?.voice_id || data.voice_id || data.data?.id || data.id || "";
  if (!voiceId) throw new SarvamError("Voice could not be saved. Please try another recording.", 502, "voice_clone_failed");
  return { voiceId, referenceText: data.data?.reference_text };
}

function audioDataUri(base64: string): string {
  try {
    const head = Buffer.from(base64.slice(0, 24), "base64");
    const ascii = head.toString("ascii", 0, 4);
    if (ascii === "RIFF") return `data:audio/wav;base64,${base64}`;
    if (ascii.startsWith("OggS")) return `data:audio/ogg;base64,${base64}`;
    if (head[0] === 0xff || head.toString("ascii", 0, 3) === "ID3") {
      return `data:audio/mpeg;base64,${base64}`;
    }
  } catch {
    // fall through to wav
  }
  return `data:audio/wav;base64,${base64}`;
}

export async function synthesizeClonedVoice({
  voiceId,
  text,
  languageCode,
}: {
  voiceId: string;
  text: string;
  languageCode?: string | null;
}): Promise<{ audio: string }> {
  const clean = text.trim().slice(0, 1000);
  if (!clean) throw new SarvamError("No text to speak.", 400, "empty_text");
  const form = new FormData();
  form.append("voice_id", voiceId);
  form.append("text", clean);
  form.append("language_code", voiceCloneLanguage(languageCode));
  const res = await sarvamFetch("/voices/clone", {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  const data = (await res.json()) as {
    audio_b64?: string;
    audio?: string;
    data?: { audio_b64?: string; audio?: string };
  };
  const b64 = data.audio_b64 || data.audio || data.data?.audio_b64 || data.data?.audio || "";
  if (!b64) throw new SarvamError("Cloned voice returned no audio.", 502, "empty_audio");
  return { audio: audioDataUri(b64) };
}

export async function deleteClonedVoice(voiceId: string): Promise<void> {
  await sarvamFetch(`/voices/delete/${encodeURIComponent(voiceId)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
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

function extractBalancedObject(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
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
    // Model may add explanation before/after the JSON object; scan balanced objects.
    const candidates: string[] = [];
    let searchFrom = 0;
    while (candidates.length < 12) {
      const start = withoutFence.indexOf("{", searchFrom);
      if (start < 0) break;
      const balanced = extractBalancedObject(withoutFence, start);
      if (balanced) candidates.push(balanced);
      searchFrom = start + 1;
    }
    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate);
      } catch {
        // try the next candidate
      }
    }
    console.error("[sarvam] unparseable JSON:", raw.slice(0, 400));
    throw new SarvamError("Model response was not valid JSON", 502, "invalid_json");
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
/* Token Factory — Embeddings (EmbeddingGemma 2)                       */
/* ------------------------------------------------------------------ */

export async function createEmbeddings(inputs: string[]): Promise<number[][]> {
  if (inputs.length === 0) return [];
  const res = await sarvamFetch("/v2/embeddings", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      model: "embeddinggemma-2",
      input: inputs,
      encoding_format: "float",
    }),
  });
  const data = (await res.json()) as {
    data?: { index?: number; embedding?: number[] }[];
  };
  const items = data.data ?? [];
  if (items.length !== inputs.length) {
    throw new SarvamError("Embeddings response was incomplete.", 502, "embeddings_incomplete");
  }
  return items
    .slice()
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((item) => item.embedding ?? []);
}

/* ------------------------------------------------------------------ */
/* Token Factory — Vision (Gemma 4 image understanding)                */
/* ------------------------------------------------------------------ */

export interface VisionProductResult {
  name: string;
  brand?: string;
  unit?: string;
  price?: number | null;
  category?: string;
  aliases?: string[];
}

export async function visionReadProduct(file: File): Promise<VisionProductResult> {
  if (!file.type.startsWith("image/")) {
    throw new SarvamError("Please upload a product photo (PNG/JPG/WebP).", 415, "unsupported_image");
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new SarvamError("Image is too large (max 8 MB).", 413, "image_too_large");
  }
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const dataUri = `data:${file.type};base64,${base64}`;
  const prompt = `You are a kirana catalog assistant. Read this product pack photo or price tag and return ONLY a JSON object with:
{"name": "product name as printed, include pack size e.g. 'Amul Taaza Doodh 500ml'", "brand": "brand or empty", "unit": "one of kg, g, L, ml, pcs, pack, dozen", "price": number or null (INR MRP/price if visible), "category": "short category e.g. Dairy, Staples, Snacks, Personal Care", "aliases": ["2-4 short search aliases like doodh, milk"]}
Do not add explanation or markdown. If the price is not visible, use null.`;

  const buildBody = (jsonMode: boolean) =>
    JSON.stringify({
      model: "gemma4",
      max_tokens: 500,
      temperature: 0.1,
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: dataUri } },
          ],
        },
      ],
    });
  let res: Response;
  try {
    res = await sarvamFetch("/v2/chat/completions", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: buildBody(true),
    });
  } catch (err) {
    if (err instanceof SarvamError && err.status === 400) {
      res = await sarvamFetch("/v2/chat/completions", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: buildBody(false),
      });
    } else {
      throw err;
    }
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null } }[];
  };
  const raw = data.choices?.[0]?.message?.content;
  if (!raw) throw new SarvamError("Gemma 4 returned an empty result.", 502, "empty_vision_result");
  let parsed: VisionProductResult;
  try {
    parsed = extractJson(raw) as VisionProductResult;
  } catch (err) {
    console.error("[vision] raw output:", raw.slice(0, 500));
    throw err;
  }
  if (!parsed || typeof parsed !== "object" || !parsed.name) {
    throw new SarvamError("Could not identify a product in this photo.", 422, "vision_no_product");
  }
  return parsed;
}

/* ------------------------------------------------------------------ */
/* Text Language Identification (/text-lid)                            */
/* ------------------------------------------------------------------ */

export async function identifyLanguage(
  text: string
): Promise<{ languageCode: LangCode | null; scriptCode: string | null }> {
  const res = await sarvamFetch("/text-lid", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ input: text.slice(0, 1000) }),
  });
  const data = (await res.json()) as {
    language_code?: string | null;
    script_code?: string | null;
  };
  return {
    languageCode: isSupportedLang(data.language_code) ? data.language_code : null,
    scriptCode: data.script_code || null,
  };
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
