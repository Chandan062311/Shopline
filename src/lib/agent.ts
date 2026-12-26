import type { AuthStore } from "./auth";
import { askStore, composeKhataReminder, draftRestockOrder } from "./assistant";
import { formatMoney, khataBalances, todayStart } from "./catalog";
import { getLang } from "./language";
import { getStoreSnapshot } from "./repo";
import { chatJson, SarvamError } from "./sarvam";
import type { LangCode, Order, OrderStatus, Product, StoreState } from "./types";

export type AgentTask = string;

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
  task: AgentTask;
  headline: string;
  summary: string;
  replyLang: LangCode;
  steps: AgentStep[];
  actions: AgentAction[];
  coworkBrief: string;
  generatedAt: number;
}

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  confirmed: "packing",
  packing: "out_for_delivery",
  out_for_delivery: "delivered",
};

function daysToExpiry(expiry?: string): number | null {
  if (!expiry) return null;
  const diff = new Date(expiry).getTime() - Date.now();
  if (!Number.isFinite(diff)) return null;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

function summarizeItems(items: { name: string; qty: number; unit: string }[]): string {
  return items
    .slice(0, 3)
    .map((i) => `${i.name} ×${i.qty}`)
    .join(", ");
}

function buildCoworkBrief({
  storeName,
  ownerLang,
  orders,
  lowStock,
  expiring,
  debtors,
}: {
  storeName: string;
  ownerLang: LangCode;
  orders: Order[];
  lowStock: Product[];
  expiring: Product[];
  debtors: { customer: string; balance: number }[];
}): string {
  const active = orders.filter((o) => ["confirmed", "packing", "out_for_delivery"].includes(o.status));
  const lines = [
    `Shopline operations brief — ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}`,
    `Store: ${storeName} · Dashboard language: ${getLang(ownerLang).label}`,
    `Pending orders: ${active.length ? active.map((o) => `${o.code} (${o.customerName}, ${formatMoney(o.total)}, ${o.status})`).join("; ") : "none"}`,
    `Low stock: ${lowStock.length ? lowStock.slice(0, 8).map((p) => `${p.name} (${p.stock} left)`).join("; ") : "none"}`,
    `Expiring within 4 days: ${expiring.length ? expiring.slice(0, 8).map((p) => `${p.name} (${p.expiry})`).join("; ") : "none"}`,
    `Udhaar outstanding: ${debtors.length ? debtors.slice(0, 8).map((d) => `${d.customer} ${formatMoney(d.balance)}`).join("; ") : "none"}`,
    "",
    "Act as a kirana shop operations teammate. Plan and prepare:",
    "1) today's order fulfilment priorities,",
    "2) a supplier restock draft for low-stock items,",
    "3) polite udhaar reminders in each customer's language.",
    "Draft everything for the shopkeeper's approval. Do not send messages or change stock without approval.",
  ];
  return lines.join("\n");
}

const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    headline: { type: "string" },
    summary: { type: "string" },
    priorities: { type: "array", items: { type: "string" } },
    orderActions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          orderId: { type: "string" },
          nextStatus: { type: "string", enum: ["packing", "out_for_delivery", "delivered"] },
          title: { type: "string" },
          detail: { type: "string" },
        },
        required: ["orderId", "nextStatus", "title", "detail"],
      },
    },
  },
  required: ["headline", "summary", "priorities", "orderActions"],
};

const PLAN_SYSTEM = `You are Shopline's shop operations agent — a practical teammate for an Indian kirana shopkeeper.
You read real shop data and turn it into a short, friendly action plan in the shopkeeper's preferred language.
Be concrete: mention real order codes, item names and rupee amounts from the data.
Never invent orders or numbers. Keep the headline under 60 characters and the summary to 2-4 short sentences.
orderActions may only advance existing pending orders to a valid next status (confirmed -> packing -> out_for_delivery -> delivered) and only when the data supports it.`;

interface AgentPlanOut {
  headline: string;
  summary: string;
  priorities: string[];
  orderActions: {
    orderId: string;
    nextStatus: OrderStatus;
    title: string;
    detail: string;
  }[];
}

function normalizeOrderActions(
  proposed: AgentPlanOut["orderActions"] | undefined,
  orders: Order[]
): AgentAction[] {
  const byId = new Map(orders.map((o) => [o.id, o]));
  const actions: AgentAction[] = [];
  const seen = new Set<string>();
  for (const item of proposed ?? []) {
    if (!item || typeof item.orderId !== "string" || seen.has(item.orderId)) continue;
    const order = byId.get(item.orderId);
    if (!order) continue;
    const allowedNext = NEXT_STATUS[order.status];
    if (!allowedNext || item.nextStatus !== allowedNext) continue;
    seen.add(item.orderId);
    actions.push({
      type: "order_status",
      title: (item.title || `${order.code}: ${allowedNext.replace(/_/g, " ")}`).slice(0, 120),
      detail: (item.detail || `${order.customerName} · ${formatMoney(order.total)}`).slice(0, 240),
      orderId: order.id,
      nextStatus: allowedNext,
    });
  }
  return actions;
}

function fallbackPlan(active: Order[]): AgentPlanOut {
  const order = active[0];
  const next = order ? NEXT_STATUS[order.status] : undefined;
  return {
    headline: order ? `${order.code} needs your attention` : "Shop overview",
    summary: order
      ? `Start with ${order.code} for ${order.customerName} (${formatMoney(order.total)}) — ${order.items.map((i) => i.name).join(", ")}.`
      : "No pending orders right now. Check stock and udhaar below.",
    priorities: order ? [`Fulfil ${order.code} (${order.status.replace(/_/g, " ")})`] : [],
    orderActions:
      order && next
        ? [
            {
              orderId: order.id,
              nextStatus: next,
              title: `${order.code}: mark ${next.replace(/_/g, " ")}`,
              detail: `${order.customerName} · ${formatMoney(order.total)} · ${summarizeItems(order.items)}`,
            },
          ]
        : [],
  };
}

async function runDailyBrief(store: AuthStore): Promise<AgentRunResult> {
  const snapshot = await getStoreSnapshot(store);
  const orders = snapshot.orders;
  const products = snapshot.products;
  const now = Date.now();
  const start = todayStart(now);
  const todays = orders.filter((o) => o.createdAt >= start && o.status !== "cancelled");
  const revenue = Math.round(todays.reduce((s, o) => s + o.total, 0) * 100) / 100;
  const active = orders.filter((o) => ["confirmed", "packing", "out_for_delivery"].includes(o.status));
  const lowStock = products.filter((p) => p.stock <= p.lowStockAt);
  const expiring = products.filter((p) => {
    const d = daysToExpiry(p.expiry);
    return d != null && d <= 4;
  });
  const debtors = khataBalances(snapshot.khata);
  const outstanding = Math.round(debtors.reduce((s, d) => s + d.balance, 0) * 100) / 100;

  const steps: AgentStep[] = [
    {
      label: "Read today's order book",
      detail: `${todays.length} order${todays.length === 1 ? "" : "s"} today · ${formatMoney(revenue)} revenue · ${active.length} pending fulfilment`,
    },
    {
      label: "Checked stock & expiry",
      detail: `${products.length} products · ${lowStock.length} low stock · ${expiring.length} expiring within 4 days`,
    },
    {
      label: "Read udhaar ledger",
      detail: `${debtors.length} customer${debtors.length === 1 ? "" : "s"} pending · ${formatMoney(outstanding)} outstanding`,
    },
    {
      label: "Planned next actions with Sarvam 105B",
      detail: "Prioritised orders, stock and udhaar into a short action plan",
    },
  ];

  const lang = store.ownerLang;
  let plan: AgentPlanOut;
  try {
    plan = await chatJson<AgentPlanOut>({
      system: `${PLAN_SYSTEM}\nWrite all text in ${getLang(lang).promptName}.`,
      user: JSON.stringify({
        store_name: store.name,
        date: new Date().toLocaleDateString("en-IN"),
        today_orders: todays.length,
        today_revenue_inr: revenue,
        pending_orders: active.slice(0, 15).map((o) => ({
          orderId: o.id,
          code: o.code,
          customer: o.customerName,
          status: o.status,
          total_inr: o.total,
          items: o.items.map((i) => `${i.name} x${i.qty}`),
          channel: o.channel || "web",
        })),
        low_stock: lowStock.slice(0, 12).map((p) => ({
          name: p.name,
          stock: p.stock,
          unit: p.unit,
          reorder_at: p.lowStockAt,
        })),
        expiring_soon: expiring.slice(0, 10).map((p) => ({
          name: p.name,
          expiry: p.expiry,
        })),
        udhaar_balances: debtors.slice(0, 10).map((d) => ({
          customer: d.customer,
          balance_inr: d.balance,
        })),
      }),
      schemaName: "shop_agent_brief",
      schema: PLAN_SCHEMA,
      maxTokens: 800,
      temperature: 0.2,
    });
  } catch (err) {
    console.error("[agent] daily brief plan fell back", err);
    plan = fallbackPlan(active);
  }

  const actions = normalizeOrderActions(plan.orderActions, active);
  for (const d of debtors.slice(0, 2)) {
    actions.push({
      type: "khata_reminder",
      title: `Follow up with ${d.customer}`,
      detail: `${formatMoney(d.balance)} udhaar pending — draft a polite reminder in their language`,
      customer: d.customer,
      amount: d.balance,
    });
  }
  if (lowStock.length > 0) {
    actions.push({
      type: "restock",
      title: `Restock ${lowStock.length} low-stock item${lowStock.length === 1 ? "" : "s"}`,
      detail: lowStock.slice(0, 5).map((p) => `${p.name} (${p.stock} ${p.unit} left)`).join(" · "),
    });
  }

  return {
    task: "daily_brief",
    headline: (plan.headline || "Today's shop brief").slice(0, 80),
    summary: (plan.summary || "").slice(0, 600),
    replyLang: lang,
    steps,
    actions: actions.slice(0, 10),
    coworkBrief: buildCoworkBrief({
      storeName: store.name,
      ownerLang: lang,
      orders,
      lowStock,
      expiring,
      debtors,
    }),
    generatedAt: Date.now(),
  };
}

async function runKhataFollowup(store: AuthStore): Promise<AgentRunResult> {
  const snapshot = await getStoreSnapshot(store);
  const debtors = khataBalances(snapshot.khata);
  const total = Math.round(debtors.reduce((s, d) => s + d.balance, 0) * 100) / 100;
  const top = debtors.slice(0, 3);
  const steps: AgentStep[] = [
    {
      label: "Read udhaar ledger",
      detail: `${debtors.length} customer${debtors.length === 1 ? "" : "s"} with pending balance · ${formatMoney(total)} outstanding`,
    },
  ];
  const actions: AgentAction[] = [];
  if (top.length > 0) {
    const reminders = await Promise.all(
      top.map((d) =>
        composeKhataReminder({
          customer: d.customer,
          amount: d.balance,
          balance: d.balance,
          lang: store.ownerLang,
          storeName: store.name,
        }).catch(() => `${d.customer} ji, ${store.name} se yaad dila rahe hain — ${formatMoney(d.balance)} udhaar baaki hai.`)
      )
    );
    top.forEach((d, idx) => {
      actions.push({
        type: "khata_reminder",
        title: `Reminder for ${d.customer}`,
        detail: `${formatMoney(d.balance)} pending · copy or call`,
        customer: d.customer,
        amount: d.balance,
        reminder: reminders[idx],
      });
    });
    steps.push({
      label: "Drafted polite reminders with Sarvam 105B",
      detail: `Prepared ${top.length} reminder${top.length === 1 ? "" : "s"} in ${getLang(store.ownerLang).label}`,
    });
  }
  return {
    task: "khata_followup",
    headline: debtors.length ? `Recover ${formatMoney(total)} udhaar` : "Udhaar is all clear",
    summary: debtors.length
      ? `${debtors.length} customer${debtors.length === 1 ? "" : "s"} owe ${formatMoney(total)} in total. Reminders are ready for the top ${top.length} — review and send from your own WhatsApp or call.`
      : "No pending udhaar right now. Keep recording credit and payments as they happen.",
    replyLang: store.ownerLang,
    steps,
    actions,
    coworkBrief: buildCoworkBrief({
      storeName: store.name,
      ownerLang: store.ownerLang,
      orders: snapshot.orders,
      lowStock: snapshot.products.filter((p) => p.stock <= p.lowStockAt),
      expiring: [],
      debtors,
    }),
    generatedAt: Date.now(),
  };
}

async function runRestockPlan(store: AuthStore): Promise<AgentRunResult> {
  const snapshot = await getStoreSnapshot(store);
  const lowStock = snapshot.products.filter((p) => p.stock <= p.lowStockAt);
  const steps: AgentStep[] = [
    {
      label: "Checked stock against reorder levels",
      detail: `${lowStock.length} of ${snapshot.products.length} product${snapshot.products.length === 1 ? "" : "s"} at or below reorder level`,
    },
  ];
  const actions: AgentAction[] = [];
  let summary = "Stock levels look healthy — nothing needs reordering right now.";
  if (lowStock.length > 0) {
    const supplierLang: LangCode = store.ownerLang === "en-IN" ? "hi-IN" : "en-IN";
    try {
      const draft = await draftRestockOrder({
        items: lowStock.slice(0, 25).map((p) => ({
          name: p.name,
          unit: p.unit,
          stock: p.stock,
          lowStockAt: p.lowStockAt,
        })),
        supplierName: "your supplier",
        ownerLang: store.ownerLang,
        supplierLang,
        storeName: store.name,
      });
      steps.push({
        label: "Drafted supplier purchase order",
        detail: `${Math.min(lowStock.length, 25)} item${lowStock.length === 1 ? "" : "s"} prepared with Sarvam 105B`,
      });
      if (draft.translated) {
        steps.push({
          label: "Translated for the supplier",
          detail: `Translated into ${getLang(supplierLang).label} with Mayura / Sarvam Translate`,
        });
      }
      actions.push({
        type: "restock",
        title: `Supplier order draft (${Math.min(lowStock.length, 25)} items)`,
        detail: draft.message,
        translated: draft.translated,
      });
      summary = `${lowStock.length} item${lowStock.length === 1 ? "" : "s"} need restocking. A supplier order draft is ready to copy and send.`;
    } catch (err) {
      console.error("[agent] restock draft failed", err);
      summary = `${lowStock.length} item${lowStock.length === 1 ? "" : "s"} are low on stock. Open the Restock tab to draft a supplier order.`;
    }
  }
  return {
    task: "restock_plan",
    headline: lowStock.length ? `${lowStock.length} item${lowStock.length === 1 ? "" : "s"} to reorder` : "Stock looks healthy",
    summary,
    replyLang: store.ownerLang,
    steps,
    actions,
    coworkBrief: buildCoworkBrief({
      storeName: store.name,
      ownerLang: store.ownerLang,
      orders: snapshot.orders,
      lowStock,
      expiring: [],
      debtors: khataBalances(snapshot.khata),
    }),
    generatedAt: Date.now(),
  };
}

async function runOrderTriage(store: AuthStore): Promise<AgentRunResult> {
  const snapshot = await getStoreSnapshot(store);
  const active = snapshot.orders.filter((o) =>
    ["confirmed", "packing", "out_for_delivery"].includes(o.status)
  );
  const steps: AgentStep[] = [
    {
      label: "Read pending order book",
      detail: `${active.length} order${active.length === 1 ? "" : "s"} waiting for fulfilment`,
    },
  ];
  if (active.length === 0) {
    return {
      task: "order_triage",
      headline: "No pending orders",
      summary: "Every order is delivered or cancelled. New WhatsApp, phone and customer-line orders will appear here automatically.",
      replyLang: store.ownerLang,
      steps,
      actions: [],
      coworkBrief: buildCoworkBrief({
        storeName: store.name,
        ownerLang: store.ownerLang,
        orders: snapshot.orders,
        lowStock: snapshot.products.filter((p) => p.stock <= p.lowStockAt),
        expiring: [],
        debtors: khataBalances(snapshot.khata),
      }),
      generatedAt: Date.now(),
    };
  }
  let plan: AgentPlanOut;
  try {
    plan = await chatJson<AgentPlanOut>({
      system: `${PLAN_SYSTEM}\nWrite all text in ${getLang(store.ownerLang).promptName}.\nFocus only on order fulfilment. For every pending order, propose its next valid status.`,
      user: JSON.stringify({
        store_name: store.name,
        pending_orders: active.slice(0, 20).map((o) => ({
          orderId: o.id,
          code: o.code,
          customer: o.customerName,
          status: o.status,
          total_inr: o.total,
          items: o.items.map((i) => `${i.name} x${i.qty}`),
          channel: o.channel || "web",
          created_at: new Date(o.createdAt).toISOString(),
        })),
      }),
      schemaName: "shop_agent_triage",
      schema: PLAN_SCHEMA,
      maxTokens: 700,
      temperature: 0.15,
    });
  } catch (err) {
    console.error("[agent] order triage fell back", err);
    plan = fallbackPlan(active);
  }
  let actions = normalizeOrderActions(plan.orderActions, active);
  if (actions.length === 0) {
    actions = active.slice(0, 8).map((order) => {
      const next = NEXT_STATUS[order.status]!;
      return {
        type: "order_status",
        title: `${order.code}: ${next.replace(/_/g, " ")}`,
        detail: `${order.customerName} · ${formatMoney(order.total)} · ${summarizeItems(order.items)}`,
        orderId: order.id,
        nextStatus: next,
      };
    });
  }
  steps.push({
    label: "Prioritised fulfilment with Sarvam 105B",
    detail: `Prepared ${actions.length} next action${actions.length === 1 ? "" : "s"}`,
  });
  return {
    task: "order_triage",
    headline: (plan.headline || "Order triage ready").slice(0, 80),
    summary: (plan.summary || `${active.length} pending orders are ready for the next step.`).slice(0, 500),
    replyLang: store.ownerLang,
    steps,
    actions,
    coworkBrief: buildCoworkBrief({
      storeName: store.name,
      ownerLang: store.ownerLang,
      orders: snapshot.orders,
      lowStock: snapshot.products.filter((p) => p.stock <= p.lowStockAt),
      expiring: [],
      debtors: khataBalances(snapshot.khata),
    }),
    generatedAt: Date.now(),
  };
}

async function runCustom(store: AuthStore, prompt: string): Promise<AgentRunResult> {
  const snapshot = await getStoreSnapshot(store);
  const state: StoreState = {
    version: 1,
    store: { name: snapshot.store.name, ownerLang: snapshot.store.ownerLang },
    products: snapshot.products,
    orders: snapshot.orders,
    khata: snapshot.khata,
    chat: { customerName: "Customer", customerLang: "hi-IN", messages: [], draft: null },
    seq: { order: snapshot.store.nextOrderNo, khata: 0, msg: 0 },
  };
  const answer = await askStore({ question: prompt, detectedLang: null, state });
  return {
    task: "custom",
    headline: prompt.slice(0, 60),
    summary: answer.answer,
    replyLang: answer.replyLang,
    steps: [
      { label: "Read your shop data", detail: "Orders, stock, expiry and khata loaded from your store" },
      { label: "Answered with Sarvam 105B", detail: `Reply prepared in ${getLang(answer.replyLang).label}` },
    ],
    actions: [],
    coworkBrief: buildCoworkBrief({
      storeName: store.name,
      ownerLang: store.ownerLang,
      orders: snapshot.orders,
      lowStock: snapshot.products.filter((p) => p.stock <= p.lowStockAt),
      expiring: [],
      debtors: khataBalances(snapshot.khata),
    }),
    generatedAt: Date.now(),
  };
}

export interface AgentTaskBlock {
  id: string;
  label: string;
  description: string;
  requiresPrompt?: boolean;
  run: (store: AuthStore, prompt?: string) => Promise<AgentRunResult>;
}

/**
 * Plug-and-play agent registry.
 * Add a new agent block here and it is immediately available through /api/agents/run
 * (and listed by GET /api/agents/run). Task blocks receive the live store context through
 * getStoreSnapshot so data access stays consistent.
 */
export const AGENT_TASK_BLOCKS: AgentTaskBlock[] = [
  {
    id: "daily_brief",
    label: "Daily shop brief",
    description: "Reads today's orders, stock, expiry and udhaar — tells you what needs attention first.",
    run: (store) => runDailyBrief(store),
  },
  {
    id: "order_triage",
    label: "Order triage",
    description: "Prioritises pending orders and prepares the next status step for each.",
    run: (store) => runOrderTriage(store),
  },
  {
    id: "khata_followup",
    label: "Khata recovery",
    description: "Finds pending udhaar and drafts polite reminders in your shop language.",
    run: (store) => runKhataFollowup(store),
  },
  {
    id: "restock_plan",
    label: "Restock planner",
    description: "Turns low-stock items into a supplier order draft, translated for the supplier.",
    run: (store) => runRestockPlan(store),
  },
  {
    id: "custom",
    label: "Custom task",
    description: "Answer any free-form question from live shop data.",
    requiresPrompt: true,
    run: (store, prompt) => runCustom(store, (prompt || "").trim().slice(0, 800)),
  },
];

export function listAgentTaskBlocks() {
  return AGENT_TASK_BLOCKS.map(({ id, label, description, requiresPrompt }) => ({
    id,
    label,
    description,
    requiresPrompt: Boolean(requiresPrompt),
  }));
}

export async function runShopAgent({
  store,
  task,
  prompt,
}: {
  store: AuthStore;
  task: string;
  prompt?: string;
}): Promise<AgentRunResult> {
  const block = AGENT_TASK_BLOCKS.find((b) => b.id === task) ?? AGENT_TASK_BLOCKS[0];
  if (block.requiresPrompt && !prompt?.trim()) {
    throw new SarvamError("Please type a task for the agent.", 400, "missing_prompt");
  }
  return block.run(store, prompt);
}
