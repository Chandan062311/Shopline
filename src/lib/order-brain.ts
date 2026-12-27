import { candidatesFor, formatMoney, matchScore, tokenize } from "./catalog";
import { getLang, resolveReplyLang } from "./language";
import {
  askPrism,
  chatJson,
  chatText,
  SarvamError,
  toPrismSignals,
  translateText,
  type PrismAnswerMap,
} from "./sarvam";
import type {
  ChatDraft,
  DraftItem,
  DraftPending,
  LangCode,
  OrderDraft,
  PrismSignals,
  Product,
  TurnResult,
} from "./types";

export interface OrderTurnInput {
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
}

interface ExtractedItem {
  raw: string;
  productId: string;
  qty: number;
}

interface Extraction {
  intent: "order" | "answer" | "confirm" | "cancel" | "question" | "chat";
  items: ExtractedItem[];
  customerName: string;
  notes: string;
  is_confirmation: boolean;
  is_cancellation: boolean;
}

const EXTRACTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["intent", "items", "customerName", "notes", "is_confirmation", "is_cancellation"],
  properties: {
    intent: {
      type: "string",
      enum: ["order", "answer", "confirm", "cancel", "question", "chat"],
    },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["raw", "productId", "qty"],
        properties: {
          raw: { type: "string", description: "Customer's words for this item" },
          productId: { type: "string", description: "Catalog id or empty string" },
          qty: { type: "number", description: "Quantity in product unit, or 0 if unclear" },
        },
      },
    },
    customerName: { type: "string" },
    notes: { type: "string" },
    is_confirmation: { type: "boolean" },
    is_cancellation: { type: "boolean" },
  },
};

const EXTRACTION_SYSTEM = `You are the order-understanding engine for Shopline, a voice-first order desk for an Indian kirana store.
You receive a customer message (transcribed speech, in Hindi, English, Hinglish or any Indian language), the shop catalog, the current draft order, the pending question Shopline asked (if any), and recent chat history.
Return a JSON object describing the customer's current order state.

Catalog rules:
- Each catalog row has: id, name, unit, price, stock, aliases.
- Choose productId ONLY from the catalog ids. Match by meaning, brand names and aliases. Messages may be in any Indian script or transliterated. For example Tamil "மாவு" / "maavu" is atta/flour and "பால்" / "paal" is milk.
- If the requested product matches several catalog rows and the message does not clearly pick one (for example "doodh" when both 500ml and 1L packs exist), set productId to "" for that item.
- If nothing in the catalog matches, set productId "".
- qty must be expressed in the chosen product's unit: kg for loose weight (convert 500 g to 0.5), L for loose liquid (convert 500 ml to 0.5), or count for pcs/pack/dozen. If the customer gives a money amount like "500 ka atta" or gives no amount for a loose kg/L item, set qty 0 so Shopline can ask. For packaged pcs/pack/dozen items with no count stated, qty is 1.
- If the customer is answering a pending question, apply the answer to the pending item and return it resolved.

items:
- items is the FULL current order after this message. Keep every existing draft item the customer still wants, add new items, update quantities, and ALSO include items you could not resolve (with productId "" or qty 0) so Shopline can ask about the first unresolved one.
- For a pure confirm, cancel, question or chat message, return items as [].

intent:
- "order": customer is stating, adding or changing items.
- "answer": customer is answering Shopline's pending question.
- "confirm": customer clearly agrees to place the current draft order (for example "haan", "bhej do", "haan bhej do", "ok", "confirm karo").
- "cancel": customer cancels.
- "question": customer asks about price, availability or anything about the shop.
- "chat": greeting or unrelated chat.

customerName and notes:
- Fill only if the customer states a name or delivery note in THIS message; otherwise return "".

Never invent products, prices or quantities. Output only the JSON object.`;

function emptyDraft(): ChatDraft {
  return { items: [], awaitingConfirmation: false, pending: null };
}

function draftItemFrom(product: Product, qty: number, raw?: string): DraftItem {
  const total = Math.round(product.price * qty * 100) / 100;
  return {
    productId: product.id,
    name: product.name,
    qty: Math.round(qty * 1000) / 1000,
    unit: product.unit,
    unitPrice: product.price,
    total,
    raw,
  };
}

function sumItems(items: DraftItem[]): number {
  return Math.round(items.reduce((s, i) => s + i.total, 0) * 100) / 100;
}

function describePending(pending: DraftPending | null | undefined, catalog: Product[]) {
  if (!pending) return null;
  const mapProduct = (id?: string) => {
    if (!id) return null;
    const p = catalog.find((x) => x.id === id);
    return p ? { id: p.id, name: p.name, unit: p.unit, price: p.price, stock: p.stock } : null;
  };
  if (pending.kind === "choose_product") {
    return {
      kind: pending.kind,
      raw: pending.raw,
      candidates: (pending.candidateIds ?? []).map((id) => mapProduct(id)).filter(Boolean),
    };
  }
  if (pending.kind === "qty") {
    return { kind: pending.kind, raw: pending.raw, product: mapProduct(pending.productId) };
  }
  if (pending.kind === "stock") {
    return {
      kind: pending.kind,
      raw: pending.raw,
      product: mapProduct(pending.productId),
      wanted_qty: pending.wantedQty,
    };
  }
  if (pending.kind === "unknown") {
    return { kind: pending.kind, raw: pending.raw };
  }
  return { kind: pending.kind };
}

interface ResolvedOutcome {
  items: DraftItem[];
  unresolved: {
    pending: DraftPending;
    product?: Product;
    candidates?: Product[];
    raw?: string;
    wantedQty?: number;
  } | null;
}

function resolveExtractedItems(
  extracted: ExtractedItem[],
  catalog: Product[],
  previousPending: DraftPending | null
): ResolvedOutcome {
  const items: DraftItem[] = [];
  let unresolved: ResolvedOutcome["unresolved"] = null;

  for (const ex of extracted) {
    const raw = (ex.raw ?? "").trim();
    const requestedId = (ex.productId ?? "").trim();
    let product: Product | undefined = requestedId
      ? catalog.find((p) => p.id === requestedId) ||
        catalog.find((p) => p.id.toLowerCase() === requestedId.toLowerCase())
      : undefined;

    let candidates: Product[] = [];
    if (!product) {
      candidates = candidatesFor(raw, catalog);
      // If we just asked "which one?", prefer the candidates we actually offered.
      if (previousPending?.kind === "choose_product" && raw) {
        const pendingIds = new Set(previousPending.candidateIds ?? []);
        const pendingMatches = candidates.filter((c) => pendingIds.has(c.id));
        if (pendingMatches.length > 0) candidates = pendingMatches;
      }
      // Prefer a clearly stronger match so an exact full name like
      // "Amul Taaza Doodh 500ml" resolves over the weaker "1L" match.
      if (candidates.length > 1) {
        const top = matchScore(raw, candidates[0]);
        const second = matchScore(raw, candidates[1]);
        if (top >= 0.75 && top - second >= 0.12) {
          product = candidates[0];
          candidates = [];
        }
      }
      if (!product) {
        if (candidates.length === 1) {
          product = candidates[0];
        } else if (candidates.length === 0) {
          if (!unresolved && raw) {
            unresolved = { pending: { kind: "unknown", raw }, raw };
          }
          continue;
        } else {
          if (!unresolved) {
            unresolved = {
              pending: {
                kind: "choose_product",
                raw,
                candidateIds: candidates.map((c) => c.id),
              },
              candidates,
              raw,
            };
          }
          continue;
        }
      }
    }

    let qty = Number(ex.qty) || 0;

    if (qty <= 0) {
      if (product.unit === "pack" || product.unit === "pcs" || product.unit === "dozen") {
        qty = 1;
      } else {
        if (!unresolved) {
          unresolved = {
            pending: { kind: "qty", productId: product.id, raw },
            product,
            raw,
          };
        }
        continue;
      }
    }

    // If the customer is answering a stock question and insists on more, clamp to stock.
    if (
      previousPending?.kind === "stock" &&
      previousPending.productId === product.id &&
      qty > product.stock &&
      product.stock > 0
    ) {
      qty = product.stock;
    }

    if (qty > product.stock) {
      if (!unresolved) {
        unresolved = {
          pending: {
            kind: "stock",
            productId: product.id,
            raw,
            wantedQty: qty,
          },
          product,
          raw,
          wantedQty: qty,
        };
      }
      continue;
    }

    if (qty <= 0) {
      if (!unresolved) {
        unresolved = {
          pending: { kind: "qty", productId: product.id, raw },
          product,
          raw,
        };
      }
      continue;
    }

    items.push(draftItemFrom(product, qty, raw));
  }

  return { items, unresolved };
}

function itemSummary(items: DraftItem[]) {
  return items.map((i) => ({
    name: i.name,
    qty: i.qty,
    unit: i.unit,
    price_per_unit: i.unitPrice,
    line_total: i.total,
  }));
}

function qtySuggestions(unit: string): string[] {
  switch (unit) {
    case "kg":
      return ["1 kg", "2 kg", "5 kg"];
    case "L":
      return ["1 L", "2 L", "500 ml"];
    case "g":
      return ["250 g", "500 g", "1 kg"];
    case "ml":
      return ["250 ml", "500 ml", "1 L"];
    default:
      return ["1", "2", "3"];
  }
}

const SUGGESTION_DICT: Record<string, Partial<Record<LangCode, string>>> = {
  "Haan, bhej do": {
    "hi-IN": "हाँ, भेज दो",
    "en-IN": "Yes, send it",
    "ta-IN": "ஆம், அனுப்புங்கள்",
    "te-IN": "అవును, పంపండి",
    "kn-IN": "ಹೌದು, ಕಳುಹಿಸಿ",
    "mr-IN": "हो, पाठवा",
    "bn-IN": "হ্যাঁ, পাঠান",
    "gu-IN": "હા, મોકલો",
    "pa-IN": "ਹਾਂ, ਭੇਜੋ",
    "ml-IN": "അതെ, അയക്കൂ",
    "od-IN": "ହଁ, ପଠାନ୍ତୁ",
  },
  Nahi: {
    "hi-IN": "नहीं",
    "en-IN": "No",
    "ta-IN": "இல்லை",
    "te-IN": "లేదు",
    "kn-IN": "ಇಲ್ಲ",
    "mr-IN": "नाही",
    "bn-IN": "না",
    "gu-IN": "ના",
    "pa-IN": "ਨਹੀਂ",
    "ml-IN": "ഇല്ല",
    "od-IN": "ନା",
  },
  "Itna hi bhej do": {
    "hi-IN": "इतना ही भेज दो",
    "en-IN": "Send just that much",
    "ta-IN": "அதை மட்டும் அனுப்புங்கள்",
    "te-IN": "అంతే పంపండి",
    "kn-IN": "ಷ್ಟೇ ಕಳುಹಿಸಿ",
    "mr-IN": "तेवढेच पाठवा",
    "bn-IN": "শুধু ওটুকু পাঠান",
    "gu-IN": "એટલું જ મોકલો",
    "pa-IN": "ਉੱਨਾ ਹੀ ਭੇਜੋ",
    "ml-IN": "അത്രയേ അയക്കൂ",
    "od-IN": "ସେତିକି ପଠାନ୍ତୁ",
  },
};

const suggestionCache = new Map<string, string[]>();

async function localizeSuggestions(items: string[], lang: LangCode): Promise<string[]> {
  if (items.length === 0) return [];
  const out: string[] = new Array(items.length).fill("");
  const needTranslate: number[] = [];

  items.forEach((item, idx) => {
    const known = SUGGESTION_DICT[item]?.[lang];
    if (known) out[idx] = known;
    else if (lang === "hi-IN") out[idx] = item;
    else needTranslate.push(idx);
  });

  if (needTranslate.length > 0) {
    const cacheKey = `${lang}|${needTranslate.map((i) => items[i]).join("|")}`;
    let localized = suggestionCache.get(cacheKey);
    if (!localized) {
      localized = await Promise.all(
        needTranslate.map((i) =>
          translateText({
            text: items[i],
            sourceLanguageCode: "hi-IN",
            targetLanguageCode: lang,
          })
            .then((r) => r.translated_text)
            .catch(() => items[i])
        )
      );
      suggestionCache.set(cacheKey, localized);
    }
    needTranslate.forEach((itemIdx, j) => {
      out[itemIdx] = localized?.[j] ?? items[itemIdx];
    });
  }

  return out;
}

interface ComposeContext {
  lang: LangCode;
  action: TurnResult["action"];
  situation: string;
  details: Record<string, unknown>;
  catalog?: { name: string; unit: string; price: number; stock: number }[];
}

function looksRomanHindi(text: string): boolean {
  return /\b(?:aapko|aapke|aapki|aap|chahiye|ke liye|kaun|kaunsa|kaunsi|kripya|namaste|bhej|hai|hain|ka|ki|ke|kya|batao|milega|hoga|wala|wali)\b/i.test(
    text
  );
}

async function composeReply(ctx: ComposeContext, fallback: string): Promise<string> {
  const lang = getLang(ctx.lang);
  const isEnglish = ctx.lang === "en-IN";
  const scriptRule = isEnglish
    ? "- Use ONLY English words in Latin script. Do not use any Hindi words or romanized Hindi (no Namaste, aapko, chahiye, ke liye). Product names may stay as printed in the catalog."
    : "- Write in native script of that language. Product and brand names may stay as they are in the catalog.";
  const system = `You are Shopline, the friendly voice assistant of an Indian kirana store.
Write the next short spoken reply to the customer in ${lang.promptName}.
Rules:
- 1 to 2 short sentences. Warm, clear and conversational, like a helpful shopkeeper.
${scriptRule}
- Include prices as ₹ when confirming an order.
- Never invent items or prices. Use only the facts given.
- Output ONLY the reply sentence(s). No quotes, no labels, no explanation.`;

  const user = JSON.stringify({
    situation: ctx.situation,
    details: ctx.details,
    catalog: ctx.catalog,
  });

  const clean = (raw: string) =>
    raw
      .trim()
      .replace(/^["']|["']$/g, "")
      .replace(/\s+/g, " ");

  try {
    const first = clean(await chatText({ system, user, maxTokens: 180, temperature: 0.35 }));
    if (!first) return fallback;
    if (!isEnglish || !looksRomanHindi(first)) return first;

    // On en-IN the model occasionally slips into romanized Hindi — retry once,
    // and if that still fails, keep the English fallback rather than confusing
    // an English-speaking customer.
    const retry = clean(
      await chatText({
        system: `${system}\nCRITICAL: Rewrite the reply using ONLY English words (no Hindi, no Hinglish, no Namaste).`,
        user,
        maxTokens: 180,
        temperature: 0.2,
      })
    );
    if (retry && !looksRomanHindi(retry)) return retry;
    return fallback;
  } catch (err) {
    if (err instanceof SarvamError) return fallback;
    return fallback;
  }
}

async function safeTranslate(
  text: string,
  source: string,
  target: string
): Promise<string | undefined> {
  if (!text || !text.trim() || source === target) return undefined;
  try {
    const res = await translateText({
      text,
      sourceLanguageCode: source,
      targetLanguageCode: target,
    });
    return res.translated_text || undefined;
  } catch {
    return undefined;
  }
}

async function safePrism(state: unknown): Promise<PrismSignals> {
  try {
    const answers: PrismAnswerMap = await askPrism(state, {
      intent: {
        type: "choice",
        instructions: "What is the customer doing in the latest message?",
        criteria: {
          order: "Customer is stating, adding or changing grocery items in an order",
          confirm: "Customer is clearly confirming they want the current draft order placed now",
          answer: "Customer is answering the shop assistant's clarifying question",
          question: "Customer is asking a question about prices, stock or the shop",
          cancel: "Customer is cancelling the order",
          other: "Greeting, thanks or unrelated chat",
        },
      },
      needs_clarification: {
        type: "noul",
        instructions:
          "Given the draft order and the customer's latest message, does the shop assistant still need to ask a clarifying question about an item, quantity or stock before confirming the order?",
      },
      is_confirmation: {
        type: "noul",
        instructions:
          "Is the customer clearly confirming they want the current draft order placed right now (for example haan / bhej do / ok)?",
      },
    });
    return toPrismSignals(answers);
  } catch {
    return { available: false };
  }
}

function pendingToUnresolved(
  pending: DraftPending,
  catalog: Product[]
): ResolvedOutcome["unresolved"] {
  if (pending.kind === "choose_product") {
    const candidates = (pending.candidateIds ?? [])
      .map((id) => catalog.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    return { pending, candidates, raw: pending.raw };
  }
  if (pending.kind === "qty" || pending.kind === "stock") {
    const product = catalog.find((p) => p.id === pending.productId);
    return { pending, product, raw: pending.raw, wantedQty: pending.wantedQty };
  }
  if (pending.kind === "unknown") {
    return { pending, raw: pending.raw };
  }
  return null;
}

function pendingAnswered(pending: DraftPending, resolved: DraftItem[]): boolean {
  if (pending.kind === "choose_product") {
    const ids = new Set(pending.candidateIds ?? []);
    return resolved.some((i) => ids.has(i.productId));
  }
  if (pending.kind === "qty" || pending.kind === "stock") {
    return resolved.some((i) => i.productId === pending.productId);
  }
  if (pending.kind === "unknown") {
    // Any valid new item means the customer moved on from the unavailable item.
    return resolved.length > 0;
  }
  return true;
}

function sanitizeDraft(draftIn: ChatDraft, catalog: Product[]): ChatDraft {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const items = draftIn.items
    .filter((i) => byId.has(i.productId))
    .map((i) => {
      const p = byId.get(i.productId)!;
      return {
        ...i,
        name: p.name,
        unit: p.unit,
        unitPrice: p.price,
        total: Math.round(p.price * i.qty * 100) / 100,
      };
    });
  let pending: DraftPending | null = draftIn.pending ?? null;
  if (pending) {
    if (
      (pending.kind === "qty" || pending.kind === "stock") &&
      pending.productId &&
      !byId.has(pending.productId)
    ) {
      pending = null;
    }
    if (pending?.kind === "choose_product") {
      const validCandidates = (pending.candidateIds ?? []).filter((id) => byId.has(id));
      pending =
        validCandidates.length > 0
          ? { ...pending, candidateIds: validCandidates }
          : null;
    }
  }
  const awaitingConfirmation = draftIn.awaitingConfirmation && items.length > 0;
  if (awaitingConfirmation && pending?.kind === "confirm") pending = { kind: "confirm" };
  if (!awaitingConfirmation && pending?.kind === "confirm") pending = null;
  return { ...draftIn, items, pending, awaitingConfirmation };
}


function parseQtyFromSegment(segment: string, product: Product): number {
  const m = segment
    .toLowerCase()
    .match(/(\d+(?:\.\d+)?)\s*(kg|kilo|kilos|g|gm|gram|grams|ml|l|litre|litres|liter|liters|pack|packs|packet|packets|pcs|piece|pieces|dozen)?/);
  if (!m) return 0;
  let qty = Number(m[1]);
  if (!Number.isFinite(qty)) return 0;
  const unit = m[2] || "";
  if (product.unit === "kg" && ["g", "gm", "gram", "grams"].includes(unit)) qty = qty / 1000;
  else if (product.unit === "L" && unit === "ml") qty = qty / 1000;
  return qty;
}

const ORDER_FILLER = new Set([
  "pack",
  "packs",
  "packet",
  "packets",
  "kilo",
  "kilos",
  "liter",
  "litre",
  "liters",
  "litres",
  "wala",
  "wali",
  "the",
  "and",
]);

function looksLikeOrderRequest(message: string, catalog: Product[]): boolean {
  const text = message.trim();
  const lower = text.toLowerCase();
  if (!lower) return false;
  if (lower.includes("?")) return false;
  if (
    /(price|rate|kitna|kitne|kitni|how much|how many|available|stock|hai kya|do you have|kya hai|batao|कीमत|भाव|उपलब्ध|स्टॉक|क्या)/i.test(
      lower
    )
  ) {
    return false;
  }
  const hasQty =
    /\b\d+(?:\.\d+)?\s*(?:kg|kilo|kilos|g|gm|gram|grams|ml|l|litre|litres|liter|liters|pack|packs|packet|packets|pcs|piece|pieces|dozen)\b|\b(?:ek|do|teen|char|chaar|paanch|panch|1|2|3|4|5|6|7|8|9|10)\b/i.test(
      lower
    );
  if (!hasQty) return false;
  return catalog.some((p) => {
    const tokens = [p.name, ...p.aliases]
      .flatMap((word) => tokenize(word))
      .filter((t) => t.length >= 3 && !ORDER_FILLER.has(t));
    return tokens.some((t) => lower.includes(t));
  });
}

function parseOrderItemsFallback(message: string, catalog: Product[]): ExtractedItem[] {
  const segments = message
    .split(/\s*(?:,|;|\+|\band\b|\baur\b|\bplus\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const items: ExtractedItem[] = [];
  for (const seg of segments.length > 0 ? segments : [message]) {
    const matches = candidatesFor(seg, catalog).slice(0, 3);
    if (matches.length === 0) continue;
    let productId = "";
    if (matches.length === 1) {
      productId = matches[0].id;
    } else {
      const top = matchScore(seg, matches[0]);
      const second = matchScore(seg, matches[1]);
      if (top >= 0.75 && top - second >= 0.12) productId = matches[0].id;
    }
    items.push({ raw: seg, productId, qty: parseQtyFromSegment(seg, matches[0]) });
  }
  return items;
}

export async function runOrderTurn(input: OrderTurnInput): Promise<TurnResult> {
  const catalog = input.catalog;
  const lang: LangCode = resolveReplyLang(input.detectedLang, input.customerLang);
  const ownerLang: LangCode = input.ownerLang ?? "hi-IN";
  const rawDraft: ChatDraft = input.draft ? { ...input.draft } : emptyDraft();
  const catalogIdSet = new Set(catalog.map((p) => p.id));
  const droppedItems = rawDraft.items
    .filter((i) => !catalogIdSet.has(i.productId))
    .map((i) => i.name);
  const draftIn: ChatDraft = sanitizeDraft(rawDraft, catalog);
  const previousPending: DraftPending | null = draftIn.pending ?? null;
  const lastShop =
    input.lastShopMessage ??
    (input.history ?? [])
      .filter((h) => h.from === "shop")
      .slice(-1)[0]?.text ??
    null;

  const shopTranslationPromise: Promise<string | undefined> =
    lang !== ownerLang
      ? safeTranslate(input.message, lang, ownerLang)
      : Promise.resolve(undefined);

  // 1. Extract structured intent + full item list with Sarvam 105B.
  const buildExtractionUser = (extra?: Record<string, unknown>) =>
    JSON.stringify({
      customer_language: getLang(lang).label,
      message: input.message,
      pending_question: describePending(previousPending, catalog),
      previous_shop_message: lastShop,
      draft_items: draftIn.items.map((i) => ({
        productId: i.productId,
        name: i.name,
        qty: i.qty,
        unit: i.unit,
      })),
      catalog: catalog.map((p) => ({
        id: p.id,
        name: p.name,
        unit: p.unit,
        price: p.price,
        stock: p.stock,
        aliases: p.aliases.slice(0, 18),
      })),
      history: (input.history ?? []).slice(-6),
      ...(extra ?? {}),
    });
  const extractOnce = async (extra?: Record<string, unknown>) =>
    chatJson<Extraction>({
      system: EXTRACTION_SYSTEM,
      user: buildExtractionUser(extra),
      schemaName: "order_turn",
      schema: EXTRACTION_SCHEMA,
      maxTokens: 900,
      temperature: 0.1,
    });

  const extract = async (extra?: Record<string, unknown>) => {
    try {
      return await extractOnce(extra);
    } catch (err) {
      console.warn(
        "[order-brain] extraction failed, retrying once",
        err instanceof Error ? err.message : err
      );
      await new Promise((resolve) => setTimeout(resolve, 250));
      return extractOnce(extra);
    }
  };

  let extraction = await extract();

  // Safety net: a clear order message must never fall through as plain chat
  // because the extractor returned an empty item list. Retry once, then parse
  // deterministically from the real catalog.
  const orderLike = looksLikeOrderRequest(input.message, catalog);
  const messageCancelHint =
    /(?:cancel(?!\s+mat)|nahi chahiye|nahin chahiye|rehne do|mat bhejo|chhodo|रद्द|ரத்து|^\s*(?:nahi+|nahin+|no+|नहीं|ना|இல்லை)\s*[.!]?\s*$)/i.test(
      input.message
    );
  if (
    orderLike &&
    (extraction.items ?? []).length === 0 &&
    !extraction.is_confirmation &&
    !extraction.is_cancellation &&
    extraction.intent !== "cancel" &&
    !messageCancelHint &&
    extraction.intent !== "question"
  ) {
    try {
      const retried = await extract({
        instruction:
          'This message clearly requests one or more items. Return intent "order" (or "answer" if answering a pending question) and include EVERY requested item in items with its raw words and quantity.',
      });
      if ((retried.items ?? []).length > 0) {
        extraction = retried;
      }
    } catch (err) {
      console.warn("[order-brain] extraction retry failed", err);
    }
    if ((extraction.items ?? []).length === 0) {
      const fallbackItems = parseOrderItemsFallback(input.message, catalog);
      if (fallbackItems.length > 0) {
        console.warn("[order-brain] deterministic item fallback used", fallbackItems);
        extraction = { ...extraction, intent: "order", items: fallbackItems };
      }
    }
  }

  const intent = extraction.intent ?? "order";
  const cancelHint =
    /(?:cancel(?!\s+mat)|nahi chahiye|nahin chahiye|rehne do|mat bhejo|chhodo|रद्द|ரத்து|^\s*(?:nahi+|nahin+|no+|नहीं|ना|இல்லை)\s*[.!]?\s*$)/i.test(
      input.message
    );
  const isCancel = extraction.is_cancellation === true || intent === "cancel" || cancelHint;
  const isConfirm = extraction.is_confirmation === true || intent === "confirm";

  const customerName =
    (extraction.customerName || "").trim() ||
    draftIn.customerName ||
    input.customerName ||
    "Customer";
  const notes = (extraction.notes || "").trim() || draftIn.notes || "";

  // 2+3. Decide the full item list for this turn, then resolve it deterministically
  // against the real catalog.
  const extractedItems = (extraction.items ?? []).filter(
    (i) => (i.raw || "").trim() || (i.productId || "").trim()
  );
  let outcome: ResolvedOutcome;

  if (isCancel) {
    outcome = { items: [], unresolved: null };
  } else if (isConfirm && extractedItems.length === 0) {
    outcome = resolveExtractedItems(
      draftIn.items.map((i) => ({ raw: i.name, productId: i.productId, qty: i.qty })),
      catalog,
      previousPending
    );
  } else if (previousPending && !isConfirm && intent !== "question") {
    // The customer is most likely answering a pending question: merge the resolved
    // answer into the existing draft instead of replacing the whole order.
    const fresh = resolveExtractedItems(extractedItems, catalog, previousPending);
    const merged = new Map(draftIn.items.map((i) => [i.productId, i]));
    for (const item of fresh.items) merged.set(item.productId, item);

    let unresolved = fresh.unresolved;
    if (
      !unresolved &&
      fresh.items.length === 0 &&
      !pendingAnswered(previousPending, fresh.items)
    ) {
      unresolved = pendingToUnresolved(previousPending, catalog);
    }
    outcome = { items: [...merged.values()], unresolved };
  } else if (extractedItems.length > 0) {
    outcome = resolveExtractedItems(extractedItems, catalog, previousPending);
  } else {
    outcome = resolveExtractedItems(
      draftIn.items.map((i) => ({ raw: i.name, productId: i.productId, qty: i.qty })),
      catalog,
      previousPending
    );
  }

  // 4. Prism decides intent + whether clarification is needed / confirmation is clear.
  const resolvedItems = outcome.items;
  const prism = await safePrism({
    customer_message: input.message,
    customer_language: getLang(lang).label,
    draft_items_before: draftIn.items.map((i) => ({
      name: i.name,
      qty: i.qty,
      unit: i.unit,
    })),
    resolved_items: itemSummary(resolvedItems),
    awaiting_confirmation: !!draftIn.awaitingConfirmation,
    pending_question: describePending(previousPending, catalog),
    shop_last_message: lastShop,
  });

  const shopNote = await shopTranslationPromise;

  // 5. Choose the action.
  let action: TurnResult["action"];
  let nextPending: DraftPending | null = null;
  let awaitingConfirmation = false;
  let order: OrderDraft | undefined;
  let suggestions: string[] = [];
  let situation: string;
  let details: Record<string, unknown> = {};

  const itemsTotal = sumItems(resolvedItems);

  if (isCancel) {
    action = "cancelled";
    situation =
      "The customer cancelled the order. Say in one short sentence that the order is cancelled and ask if they need anything else. Do not say the order is not cancelled.";
    details = { message: input.message };
    suggestions = [];
  } else if (outcome.unresolved) {
    action = "clarify";
    awaitingConfirmation = false;
    nextPending = outcome.unresolved.pending;
    const u = outcome.unresolved;

    if (u.pending.kind === "choose_product" && u.candidates) {
      situation = "Product is ambiguous — ask which option the customer wants";
      details = {
        raw: u.raw,
        candidates: u.candidates.map((c) => ({ name: c.name, price: c.price, unit: c.unit })),
      };
      suggestions = u.candidates.map((c) => c.name);
    } else if (u.pending.kind === "qty" && u.product) {
      situation = "Quantity is missing — ask how much the customer wants";
      details = {
        product: u.product.name,
        unit: u.product.unit,
        price: u.product.price,
        raw: u.raw,
      };
      suggestions = qtySuggestions(u.product.unit);
    } else if (u.pending.kind === "stock" && u.product) {
      situation =
        u.product.stock > 0
          ? "Requested quantity is more than stock — tell the customer how much is left and ask if that is okay"
          : "Product is out of stock — tell the customer and ask if they want something else";
      details = {
        product: u.product.name,
        unit: u.product.unit,
        stock_left: u.product.stock,
        wanted: u.wantedQty,
      };
      suggestions = u.product.stock > 0 ? ["Itna hi bhej do", "Nahi"] : ["Nahi"];
    } else {
      situation = "Product is not in the catalog — say so politely and ask if they want something else";
      const available = catalog.filter((p) => p.stock > 0).slice(0, 5).map((p) => p.name);
      details = { raw: u.raw, available_products: available };
      suggestions = available.slice(0, 3);
    }
  } else if (intent === "question" && extractedItems.length === 0 && !isConfirm && !isCancel) {
    action = "chat";
    awaitingConfirmation = !!draftIn.awaitingConfirmation && draftIn.items.length > 0;
    nextPending = previousPending && previousPending.kind !== "unknown" ? previousPending : null;
    situation = "Answer the customer's question briefly using the catalog";
    details = { question: input.message };
    suggestions =
      draftIn.items.length > 0
        ? ["Haan, bhej do", "Nahi"]
        : catalog.filter((p) => p.stock > 0).slice(0, 3).map((p) => p.name);
  } else if (isConfirm && resolvedItems.length > 0) {
    const needsSecondConfirm =
      !draftIn.awaitingConfirmation ||
      (prism.available &&
        typeof prism.isConfirmation === "number" &&
        prism.isConfirmation < 0.45);

    if (needsSecondConfirm) {
      action = "clarify";
      awaitingConfirmation = true;
      nextPending = { kind: "confirm" };
      situation = "Ask the customer to clearly confirm the draft order (haan ya nahi)";
      details = { items: itemSummary(resolvedItems), total: itemsTotal, notes };
      suggestions = ["Haan, bhej do", "Nahi"];
    } else {
      action = "placed";
      awaitingConfirmation = false;
      nextPending = null;

      // The client history usually already includes the latest customer message;
      // drop it so the stored conversation has no duplicate.
      const prevCustomerTexts = (input.history ?? [])
        .filter((h) => h.from === "customer")
        .map((h) => (h.text ?? "").trim())
        .filter(Boolean);
      const currentText = input.message.trim();
      if (
        prevCustomerTexts.length > 0 &&
        prevCustomerTexts[prevCustomerTexts.length - 1] === currentText
      ) {
        prevCustomerTexts.pop();
      }
      const snippets = [...prevCustomerTexts, currentText].slice(-3);
      const orderCustomerText = snippets.join(" · ").slice(0, 500);
      let orderShopNote = shopNote;
      if (lang !== ownerLang && orderCustomerText) {
        const translated = await safeTranslate(orderCustomerText, lang, ownerLang);
        if (translated) orderShopNote = translated;
      }

      order = {
        items: resolvedItems,
        total: itemsTotal,
        customerName,
        notes: notes || undefined,
        customerText: orderCustomerText || input.message,
        sourceLang: lang,
        shopNote: orderShopNote,
        prism,
      };
      situation = input.nextOrderCode
        ? `Order placed as ${input.nextOrderCode} — thank the customer and confirm it will be delivered`
        : "Order placed — thank the customer and confirm it will be delivered";
      details = {
        items: itemSummary(resolvedItems),
        total: itemsTotal,
        notes,
        order_code: input.nextOrderCode,
      };
      suggestions = [];
    }
  } else if (resolvedItems.length > 0) {
    action = "confirm_order";
    awaitingConfirmation = true;
    nextPending = null;
    situation = "Confirm the draft order with item prices and ask them to say haan to place it";
    details = { items: itemSummary(resolvedItems), total: itemsTotal, notes };
    suggestions = ["Haan, bhej do", "Nahi"];
  } else {
    action = "chat";
    awaitingConfirmation = !!draftIn.awaitingConfirmation && draftIn.items.length > 0;
    nextPending = draftIn.pending ?? null;

    if (
      droppedItems.length > 0 &&
      draftIn.items.length === 0 &&
      !draftIn.awaitingConfirmation
    ) {
      const available = catalog.filter((p) => p.stock > 0).slice(0, 5).map((p) => p.name);
      situation =
        "Some items in the customer's previous draft are no longer available — apologise briefly and ask them to send their order again";
      details = { unavailable_items: droppedItems, available_products: available };
      suggestions = available.slice(0, 3);
    } else if (intent === "question") {
      situation = "Answer the customer's question briefly using the catalog";
      details = { question: input.message };
    } else if (draftIn.awaitingConfirmation && draftIn.items.length > 0) {
      situation =
        "Customer sent something other than a clear yes/no — remind them about the draft order and ask haan ya nahi";
      details = { items: itemSummary(draftIn.items), total: sumItems(draftIn.items) };
      suggestions = ["Haan, bhej do", "Nahi"];
    } else {
      situation = "Greet or reply briefly and invite the customer to send their order by voice or text";
      details = { message: input.message };
    }
  }

  // 6. Compose the customer-facing reply in their language.
  const catalogFacts =
    action === "chat" && intent === "question"
      ? catalog.map((p) => ({ name: p.name, unit: p.unit, price: p.price, stock: p.stock }))
      : undefined;

  const fallbackReply =
    lang === "en-IN"
      ? action === "placed"
        ? `Your order is placed. Total ${formatMoney(itemsTotal)}. We will deliver it soon.`
        : action === "confirm_order"
        ? `Your order total is ${formatMoney(itemsTotal)}. Should I send it?`
        : action === "cancelled"
        ? "Okay, the order is cancelled."
        : "Please tell me what you need."
      : action === "placed"
      ? `Aapka order place ho gaya. Total ${formatMoney(itemsTotal)}. Jaldi deliver kar denge.`
      : action === "confirm_order"
      ? `Aapka order total ${formatMoney(itemsTotal)} hai. Bhej doon?`
      : action === "cancelled"
      ? "Theek hai, order cancel kar diya."
      : "Kripya batayein kya chahiye.";

  let reply = await composeReply(
    { lang, action, situation, details, catalog: catalogFacts },
    fallbackReply
  );
  reply = reply.replace(/^["“]|["”]$/g, "").trim();

  // 7. Build updated draft and suggestions.
  const draftOut: ChatDraft | null =
    action === "placed"
      ? null
      : {
          items: action === "chat" ? draftIn.items : resolvedItems,
          awaitingConfirmation,
          pending: nextPending,
          customerName,
          notes: notes || undefined,
        };

  if (action === "chat" && !draftIn.awaitingConfirmation && (intent === "question" || intent === "chat")) {
    draftOut!.items = draftIn.items;
    draftOut!.pending = nextPending;
  }

  const localized = await localizeSuggestions(suggestions, lang);

  return {
    action,
    reply,
    replyLang: lang,
    draft: draftOut,
    suggestions: localized,
    prism,
    shopNote,
    order,
  };
}
