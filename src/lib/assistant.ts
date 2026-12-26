import { formatMoney, khataBalances, todayStart } from "./catalog";
import { getLang } from "./language";
import { chatJson, chatText, SarvamError, translateText } from "./sarvam";
import type {
  KhataEntry,
  LangCode,
  Order,
  Product,
  RestockDraftResult,
  StoreState,
} from "./types";

function stripAudio(state: StoreState): StoreState {
  return {
    ...state,
    chat: {
      ...state.chat,
      messages: state.chat.messages.map((m) => ({ ...m, audio: undefined })),
    },
  };
}

export interface SanitizedStoreState {
  store: StoreState["store"];
  products: Product[];
  orders: Order[];
  khata: KhataEntry[];
}

export function sanitizeStoreState(state: StoreState): SanitizedStoreState {
  const clean = stripAudio(state);
  return {
    store: clean.store,
    products: clean.products,
    orders: clean.orders,
    khata: clean.khata,
  };
}

/* ------------------------------------------------------------------ */
/* Ask your store                                                      */
/* ------------------------------------------------------------------ */

export interface AskStoreInput {
  question: string;
  detectedLang?: string | null;
  state: SanitizedStoreState;
}

export interface AskStoreOutput {
  answer: string;
  replyLang: LangCode;
  translatedQuestion?: string;
}

export async function askStore(input: AskStoreInput): Promise<AskStoreOutput> {
  const ownerLang = input.state.store.ownerLang;
  const owner = getLang(ownerLang);
  const now = Date.now();
  const start = todayStart(now);

  let question = input.question.trim();
  let translatedQuestion: string | undefined;

  const detected = input.detectedLang ?? "";
  if (detected && detected !== ownerLang && detected.slice(0, 2) !== ownerLang.slice(0, 2)) {
    try {
      const t = await translateText({
        text: question,
        sourceLanguageCode: detected,
        targetLanguageCode: ownerLang,
      });
      if (t.translated_text) {
        question = t.translated_text;
        translatedQuestion = t.translated_text;
      }
    } catch {
      // ignore and continue with the original question
    }
  }

  const todaysOrders = input.state.orders.filter((o) => o.createdAt >= start);
  const activeOrders = todaysOrders.filter((o) => o.status !== "cancelled");
  const revenueToday = Math.round(activeOrders.reduce((s, o) => s + o.total, 0) * 100) / 100;
  const statusCount = (status: Order["status"]) =>
    todaysOrders.filter((o) => o.status === status).length;
  const balances = khataBalances(input.state.khata);
  const khataTotal = Math.round(balances.reduce((s, b) => s + b.balance, 0) * 100) / 100;

  const lowStock = input.state.products
    .filter((p) => p.stock <= p.lowStockAt)
    .map((p) => ({ name: p.name, stock: p.stock, unit: p.unit, low_at: p.lowStockAt }));

  const expiryCutoff = now + 4 * 24 * 60 * 60 * 1000;
  const expiring = input.state.products
    .filter((p) => p.expiry && new Date(p.expiry).getTime() <= expiryCutoff)
    .map((p) => ({ name: p.name, expiry: p.expiry, stock: p.stock, unit: p.unit }));

  const facts = {
    store_name: input.state.store.name,
    today: new Date(now).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
    today_orders_count: todaysOrders.length,
    today_revenue_inr: revenueToday,
    orders_by_status: {
      confirmed: statusCount("confirmed"),
      packing: statusCount("packing"),
      out_for_delivery: statusCount("out_for_delivery"),
      delivered_today: statusCount("delivered"),
      cancelled: statusCount("cancelled"),
    },
    todays_orders: todaysOrders
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((o) => ({
        code: o.code,
        customer: o.customerName,
        total: o.total,
        status: o.status,
        items: o.items.map((i) => `${i.name} x ${i.qty} ${i.unit}`),
      })),
    khata_total_outstanding_inr: khataTotal,
    khata_balances: balances,
    low_stock: lowStock,
    expiring_soon: expiring,
    products: input.state.products.map((p) => ({
      name: p.name,
      price: p.price,
      stock: p.stock,
      unit: p.unit,
    })),
  };

  const system = `You are Shopline's store assistant. The shopkeeper asks you a question by voice.
Answer ONLY from the store data you are given. Be exact with numbers, rupees and names.
Do not do arithmetic yourself when a total or count is already given in the data.
Write 1 to 3 short spoken sentences in ${owner.promptName}. Output only the answer text, no labels or markdown.`;

  let answer: string;
  try {
    answer = await chatText({
      system,
      user: JSON.stringify({ question, store_data: facts }),
      maxTokens: 260,
      temperature: 0.2,
    });
    answer = answer.trim().replace(/\s+/g, " ");
  } catch (err) {
    if (!(err instanceof SarvamError)) throw err;
    answer =
      `Aaj ${todaysOrders.length} order aaye hain, total revenue ${formatMoney(revenueToday)}, ` +
      `aur udhaar total ${formatMoney(khataTotal)} hai.`;
  }

  return { answer, replyLang: ownerLang, translatedQuestion };
}

/* ------------------------------------------------------------------ */
/* Khata — parse a voice entry                                         */
/* ------------------------------------------------------------------ */

const KHATA_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["customer", "amount", "kind", "note"],
  properties: {
    customer: { type: "string" },
    amount: { type: "number" },
    kind: { type: "string", enum: ["credit", "payment"] },
    note: { type: "string" },
  },
};

const KHATA_SYSTEM = `You turn a kirana shopkeeper's spoken sentence into a khata (credit ledger) entry.
Return JSON with:
- customer: the person's name. If the sentence clearly refers to one of the known customers, use the exact known name; otherwise use the name as spoken.
- amount: amount in rupees as a number. Words like paanch sau = 500, do hazaar = 2000.
- kind: "credit" for udhaar / borrowed / owes (khata me likhna, udhaar); "payment" when the customer paid money back or cleared dues (jama, diya, payment, paise diye).
- note: short reason if mentioned, else "".
If you cannot find an amount or a name, set amount 0 or customer "".
Output only the JSON object.`;

interface KhataExtraction {
  customer: string;
  amount: number;
  kind: "credit" | "payment";
  note: string;
}

export interface KhataParseInput {
  message: string;
  ownerLang: LangCode;
  knownCustomers: { customer: string; balance: number }[];
  detectedLang?: string | null;
}

export interface KhataParseOutput {
  customer: string;
  amount: number;
  kind: "credit" | "payment";
  note?: string;
  reply: string;
  confident: boolean;
  balanceAfter?: number;
}

export async function parseKhataEntry(input: KhataParseInput): Promise<KhataParseOutput> {
  let message = input.message.trim();
  const detected = input.detectedLang ?? "";
  if (detected && detected.slice(0, 2) !== input.ownerLang.slice(0, 2)) {
    try {
      const t = await translateText({
        text: message,
        sourceLanguageCode: detected,
        targetLanguageCode: input.ownerLang,
      });
      if (t.translated_text) message = t.translated_text;
    } catch {
      // keep original
    }
  }

  const ex = await chatJson<KhataExtraction>({
    system: KHATA_SYSTEM,
    user: JSON.stringify({
      message,
      known_customers: input.knownCustomers,
    }),
    schemaName: "khata_entry",
    schema: KHATA_SCHEMA,
    maxTokens: 300,
    temperature: 0.1,
  });

  const customer = (ex.customer || "").trim();
  const amount = Number(ex.amount) || 0;
  const kind: "credit" | "payment" = ex.kind === "payment" ? "payment" : "credit";
  const confident = customer.length > 0 && amount > 0;

  // Try to reconcile the spoken name with a known customer.
  let resolvedName = customer;
  if (customer) {
    const lower = customer.toLowerCase();
    const matches = input.knownCustomers.filter(
      (c) =>
        c.customer.toLowerCase() === lower ||
        c.customer.toLowerCase().split(" ")[0] === lower ||
        c.customer.toLowerCase().includes(lower) ||
        lower.includes(c.customer.toLowerCase().split(" ")[0])
    );
    if (matches.length === 1) resolvedName = matches[0].customer;
  }

  const existing = input.knownCustomers.find((c) => c.customer === resolvedName);
  const balanceAfter =
    existing !== undefined && confident
      ? Math.round((existing.balance + (kind === "credit" ? amount : -amount)) * 100) / 100
      : undefined;

  let reply: string;
  if (confident) {
    reply = await composeKhataConfirmation({
      lang: input.ownerLang,
      name: resolvedName,
      amount,
      kind,
      balanceAfter,
      note: ex.note || undefined,
    });
  } else {
    reply = await composeKhataClarification(input.ownerLang);
  }

  return {
    customer: resolvedName,
    amount,
    kind,
    note: ex.note || undefined,
    reply,
    confident,
    balanceAfter,
  };
}

async function composeKhataConfirmation({
  lang,
  name,
  amount,
  kind,
  balanceAfter,
  note,
}: {
  lang: LangCode;
  name: string;
  amount: number;
  kind: "credit" | "payment";
  balanceAfter?: number;
  note?: string;
}): Promise<string> {
  const meta = getLang(lang);
  const system = `You are Shopline, a kirana shop assistant speaking to the shopkeeper in ${meta.promptName}.
Confirm in 1-2 short sentences that you recorded a khata entry.
If kind is credit, say you added udhaar; if payment, say you recorded the payment.
Mention the customer name, the amount, and the new balance if given. Output only the sentence(s).`;
  const facts = {
    customer: name,
    amount_inr: amount,
    kind,
    balance_after_inr: balanceAfter,
    note,
  };
  try {
    const text = await chatText({
      system,
      user: JSON.stringify(facts),
      maxTokens: 140,
      temperature: 0.2,
    });
    return text.trim().replace(/\s+/g, " ");
  } catch {
    return `${name} ka ${kind === "credit" ? "udhaar" : "payment"} ${formatMoney(amount)} likh diya.`;
  }
}

async function composeKhataClarification(lang: LangCode): Promise<string> {
  const meta = getLang(lang);
  const system = `You are Shopline, a kirana shop assistant speaking to the shopkeeper in ${meta.promptName}.
You could not understand the name or amount for a khata entry. Ask them briefly (1 short sentence) to say the name and amount again. Output only the sentence.`;
  try {
    const text = await chatText({
      system,
      user: JSON.stringify({ problem: "name or amount missing" }),
      maxTokens: 80,
      temperature: 0.2,
    });
    return text.trim().replace(/\s+/g, " ");
  } catch {
    return "Naam aur amount phir se batayein.";
  }
}

/* ------------------------------------------------------------------ */
/* Khata reminder in customer's language                               */
/* ------------------------------------------------------------------ */

export async function composeKhataReminder({
  customer,
  amount,
  balance,
  lang,
  storeName,
}: {
  customer: string;
  amount: number;
  balance?: number;
  lang: LangCode;
  storeName: string;
}): Promise<string> {
  const meta = getLang(lang);
  const system = `You are Shopline, a friendly kirana shop assistant.
Write a short, polite payment reminder voice message to a customer in ${meta.promptName} (1-2 sentences).
Mention the shop name and the pending amount in rupees. Be warm and respectful, never threatening, never rude.
Output only the message text.`;
  try {
    const text = await chatText({
      system,
      user: JSON.stringify({
        customer_name: customer,
        pending_amount_inr: amount,
        total_balance_inr: balance,
        shop_name: storeName,
      }),
      maxTokens: 160,
      temperature: 0.35,
    });
    return text.trim().replace(/\s+/g, " ");
  } catch {
    return `${customer} ji, ${storeName} se yaad dila rahe hain — ${formatMoney(
      balance ?? amount
    )} udhaar baaki hai. Suvidha ho to de dijiye.`;
  }
}

/* ------------------------------------------------------------------ */
/* Restock — draft a supplier order message                            */
/* ------------------------------------------------------------------ */

export interface RestockInput {
  items: { name: string; unit: string; stock: number; lowStockAt: number }[];
  supplierName?: string;
  supplierLang: LangCode;
  ownerLang: LangCode;
  storeName: string;
}

export async function draftRestockOrder(input: RestockInput): Promise<RestockDraftResult> {
  if (input.items.length === 0) {
    throw new SarvamError("No low-stock items to restock.", 400, "empty_restock");
  }

  const planned = input.items.map((item) => {
    const target = Math.max(item.lowStockAt * 2, 6);
    const orderQty = Math.max(1, Math.ceil(target - item.stock));
    return { ...item, orderQty };
  });

  const owner = getLang(input.ownerLang);
  const system = `You are Shopline's restocking assistant for an Indian kirana store.
Write a short, clear supplier purchase order message in ${owner.promptName}.
List each item with its order quantity and unit, one per line, then a polite closing.
Use the given quantities exactly; do not add or remove items or invent numbers.
Output only the message text.`;

  let message: string;
  try {
    message = await chatText({
      system,
      user: JSON.stringify({
        store_name: input.storeName,
        supplier_name: input.supplierName || "",
        items: planned.map((i) => ({
          name: i.name,
          order_qty: i.orderQty,
          unit: i.unit,
          current_stock: i.stock,
        })),
      }),
      maxTokens: 400,
      temperature: 0.2,
    });
    message = message.trim();
  } catch {
    message = [
      `Namaste${input.supplierName ? " " + input.supplierName : ""}, ${input.storeName} se order:`,
      ...planned.map((i) => `- ${i.name}: ${i.orderQty} ${i.unit}`),
      "Kal tak bhej dijiye, dhanyavaad.",
    ].join("\n");
  }

  let translated: string | undefined;
  if (input.supplierLang !== input.ownerLang) {
    try {
      const t = await translateText({
        text: message,
        sourceLanguageCode: input.ownerLang,
        targetLanguageCode: input.supplierLang,
      });
      translated = t.translated_text || undefined;
    } catch {
      translated = undefined;
    }
  }

  return {
    message,
    translated,
    supplierLang: input.supplierLang,
    items: planned.map((i) => ({ name: i.name, orderQty: i.orderQty, unit: i.unit })),
  };
}
