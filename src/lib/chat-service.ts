import type { AuthStore } from "./auth";
import { runOrderTurn, type OrderTurnInput } from "./order-brain";
import {
  appendConversationMessage,
  consumeNextOrderNumber,
  createOrder,
  decrementStockForItems,
  getNextOrderNumber,
  getRecentHistory,
  listProducts,
  updateConversation,
  upsertCustomerContact,
  type Conversation,
} from "./repo";
import { semanticProductSearch } from "./semantic";
import { isSupportedLang } from "./language";
import { candidatesFor } from "./catalog";
import type {
  ChatMessage,
  LangCode,
  Order,
  Product,
  TurnResult,
} from "./types";

export interface ProcessIncomingInput {
  store: AuthStore;
  conversation: Conversation;
  message: string;
  detectedLang?: string | null;
  kind?: "text" | "voice";
  channel: "web" | "whatsapp" | "call";
  customerPhone?: string;
  customerName?: string;
}

export interface ProcessIncomingResult {
  turn: TurnResult;
  customerMessage: ChatMessage;
  shopMessage: ChatMessage;
  orderCardMessage?: ChatMessage;
  order?: Order;
  conversationId: string;
  customerLang: LangCode;
}

async function selectPromptCatalog(
  store: AuthStore,
  products: Product[],
  message: string
): Promise<Product[]> {
  if (products.length <= 64) return products;
  try {
    const semantic = await semanticProductSearch(store.id, products, message, { topK: 30, minScore: 0 });
    const selected = new Map<string, Product>();
    for (const s of semantic) selected.set(s.product.id, s.product);
    for (const c of candidatesFor(message, products)) {
      if (selected.size >= 48) break;
      selected.set(c.id, c);
    }
    for (const p of products) {
      if (selected.size >= 64) break;
      selected.set(p.id, p);
    }
    return [...selected.values()];
  } catch (err) {
    console.error("[chat] semantic catalog prefilter failed", err);
    return products.slice(0, 64);
  }
}

export async function processIncomingMessage(
  input: ProcessIncomingInput
): Promise<ProcessIncomingResult> {
  const { store, conversation } = input;
  const allProducts = await listProducts(store.id);

  // Every WhatsApp/phone contact is automatically saved to the shop's customer book.
  if (input.customerPhone && (input.channel === "whatsapp" || input.channel === "call")) {
    await upsertCustomerContact({
      storeId: store.id,
      phone: input.customerPhone,
      name: input.customerName || conversation.customerName,
      whatsappName: input.channel === "whatsapp" ? input.customerName || null : null,
      channel: input.channel,
      lang: isSupportedLang(input.detectedLang) ? input.detectedLang : conversation.customerLang,
    }).catch((err) => console.warn("[customers] contact save failed", err));
  }

  // Empty catalog: don't send nonsense item suggestions or let the LLM loop.
  if (allProducts.length === 0) {
    const customerLang: LangCode = isSupportedLang(input.detectedLang)
      ? input.detectedLang
      : conversation.customerLang;
    const reply =
      input.channel === "web"
        ? "This shop hasn't added any products yet. Add products from the Stock tab first, then try again."
        : "Sorry, this shop is not accepting orders right now. Please contact the shopkeeper directly.";
    const turn: TurnResult = {
      action: "clarify",
      reply,
      replyLang: customerLang,
      draft: null,
      suggestions: [],
      prism: { available: false },
    };
    const customerMessage = await appendConversationMessage(conversation.id, {
      role: "customer",
      kind: input.kind || "text",
      text: input.message,
      lang: customerLang,
    });
    const shopMessage = await appendConversationMessage(conversation.id, {
      role: "shop",
      kind: "voice",
      text: reply,
      lang: customerLang,
      prism: turn.prism,
    });
    await updateConversation(conversation.id, {
      draft: null,
      suggestions: [],
      customerName: input.customerName || conversation.customerName,
      customerLang,
    });
    return {
      turn,
      customerMessage,
      shopMessage,
      conversationId: conversation.id,
      customerLang,
    };
  }

  const catalog = await selectPromptCatalog(store, allProducts, input.message);
  const history = await getRecentHistory(conversation.id, 8);
  const lastShopMessage = [...history].reverse().find((h) => h.from === "shop")?.text;
  const nextOrderNumber = await getNextOrderNumber(store.id);
  const nextOrderCode = `#${nextOrderNumber}`;

  const baseTurnInput: OrderTurnInput = {
    message: input.message.slice(0, 2000),
    detectedLang: input.detectedLang,
    customerLang: conversation.customerLang,
    draft: conversation.draft,
    catalog,
    customerName: input.customerName || conversation.customerName,
    history,
    lastShopMessage,
    ownerLang: store.ownerLang,
    nextOrderCode,
  };

  let turn = await runOrderTurn(baseTurnInput);

  // Semantic fallback (EmbeddingGemma 2): if the lexical resolver found no match
  // for an item, look up the catalog by meaning and retry the turn once.
  if (
    turn.action === "clarify" &&
    turn.draft?.pending?.kind === "unknown" &&
    turn.draft.pending.raw
  ) {
    const raw = turn.draft.pending.raw;
    try {
      const matches = await semanticProductSearch(store.id, allProducts, raw, {
        topK: 3,
        minScore: 0.55,
      });
      const top = matches[0];
      const second = matches[1];
      if (
        top &&
        top.score >= 0.66 &&
        (!second || top.score - second.score >= 0.03)
      ) {
        console.log(
          `[chat] semantic match "${raw}" -> ${top.product.name} (${top.score.toFixed(2)})`
        );
        const augmented = catalog.some((p) => p.id === top.product.id)
          ? catalog.map((p) =>
              p.id === top.product.id ? { ...p, aliases: [...p.aliases, raw] } : p
            )
          : [...catalog, { ...top.product, aliases: [...top.product.aliases, raw] }];
        const retry = await runOrderTurn({ ...baseTurnInput, catalog: augmented });
        if (!(retry.action === "clarify" && retry.draft?.pending?.kind === "unknown")) {
          turn = retry;
        }
      }
    } catch (err) {
      console.error("[chat] semantic fallback failed", err);
    }
  }

  const resolvedLang: LangCode = isSupportedLang(input.detectedLang)
    ? input.detectedLang
    : conversation.customerLang;
  const customerLang = turn.replyLang || resolvedLang;

  const customerName =
    turn.order?.customerName ||
    turn.draft?.customerName ||
    input.customerName ||
    conversation.customerName ||
    "Customer";

  const customerMessage = await appendConversationMessage(conversation.id, {
    role: "customer",
    kind: input.kind || "text",
    text: input.message,
    lang: resolvedLang,
  });

  const shopMessage = await appendConversationMessage(conversation.id, {
    role: "shop",
    kind: "voice",
    text: turn.reply,
    lang: customerLang,
    prism: turn.prism,
  });

  let order: Order | undefined;
  let orderCardMessage: ChatMessage | undefined;

  if (turn.action === "placed" && turn.order) {
    const consumed = await consumeNextOrderNumber(store.id);
    const code = `#${Number.isFinite(consumed) ? consumed : nextOrderNumber}`;
    order = await createOrder(store.id, {
      code,
      customerName,
      customerPhone: input.customerPhone,
      customerLang: turn.order.sourceLang ?? customerLang,
      items: turn.order.items,
      total: turn.order.total,
      notes: turn.order.notes,
      customerText: turn.order.customerText,
      shopNote: turn.order.shopNote,
      prism: turn.prism,
      channel: input.channel,
    });
    await decrementStockForItems(store.id, turn.order.items);
    if (order.customerPhone) {
      await upsertCustomerContact({
        storeId: store.id,
        phone: order.customerPhone,
        name: order.customerName,
        whatsappName: input.channel === "whatsapp" ? input.customerName || null : null,
        channel: input.channel,
        lang: order.customerLang,
      }).catch((err) => console.warn("[customers] order contact save failed", err));
    }
    orderCardMessage = await appendConversationMessage(conversation.id, {
      role: "shop",
      kind: "order_card",
      text: "Order placed",
      lang: customerLang,
      orderId: order.id,
    });
  }

  await updateConversation(conversation.id, {
    draft: turn.action === "placed" ? null : turn.draft,
    suggestions: turn.action === "placed" ? [] : turn.suggestions,
    customerName,
    customerLang,
  });

  return {
    turn,
    customerMessage,
    shopMessage,
    orderCardMessage,
    order,
    conversationId: conversation.id,
    customerLang,
  };
}
