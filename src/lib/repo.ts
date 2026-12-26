import crypto from "node:crypto";
import { hashPassword } from "./auth";
import type { AuthStore, AuthUser } from "./auth";
import { newId, q, q1, toDateOnly, toMillis } from "./db";
import { createSeedState } from "./seed";
import type {
  ChatDraft,
  ChatMessage,
  KhataEntry,
  LangCode,
  Order,
  OrderItem,
  OrderStatus,
  PrismSignals,
  Product,
  Unit,
} from "./types";

/* ------------------------------------------------------------------ */
/* Row mappers                                                         */
/* ------------------------------------------------------------------ */

interface StoreRow {
  id: string;
  slug: string;
  name: string;
  owner_lang: string;
  next_order_no: number;
  whatsapp_number: string | null;
  whatsapp_phone_number_id: string | null;
  whatsapp_notify_number: string | null;
  created_at: unknown;
  updated_at?: unknown;
}

interface ProductRow {
  id: string;
  store_id: string;
  name: string;
  aliases: unknown;
  unit: string;
  price: unknown;
  stock: unknown;
  low_stock_at: unknown;
  category: string;
  expiry: unknown;
  embedding?: unknown;
}

interface OrderRow {
  id: string;
  store_id: string;
  code: string;
  customer_name: string;
  customer_phone: string | null;
  customer_lang: string;
  items: unknown;
  total: unknown;
  status: string;
  notes: string | null;
  customer_text: string | null;
  shop_note: string | null;
  prism: unknown;
  channel: string;
  created_at: unknown;
}

interface KhataRow {
  id: string;
  store_id: string;
  customer: string;
  amount: unknown;
  kind: string;
  note: string | null;
  created_at: unknown;
}

interface ConversationRow {
  id: string;
  store_id: string;
  channel: string;
  external_key: string;
  customer_name: string;
  customer_lang: string;
  draft: unknown;
  suggestions: unknown;
  created_at: unknown;
  updated_at: unknown;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  role: string;
  kind: string;
  text: string;
  lang: string | null;
  prism: unknown;
  order_id: string | null;
  created_at: unknown;
}

function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseJsonObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object") return value as Record<string, unknown>;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function mapStore(row: StoreRow): AuthStore {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    ownerLang: (row.owner_lang || "hi-IN") as LangCode,
    nextOrderNo: Number(row.next_order_no) || 1000,
    whatsappNumber: row.whatsapp_number || null,
    whatsappPhoneNumberId: row.whatsapp_phone_number_id || null,
    whatsappNotifyNumber: row.whatsapp_notify_number || null,
  };
}

export function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    aliases: parseJsonArray(row.aliases).filter((a): a is string => typeof a === "string"),
    unit: (row.unit || "pcs") as Unit,
    price: Number(row.price) || 0,
    stock: Number(row.stock) || 0,
    lowStockAt: Number(row.low_stock_at) || 1,
    category: row.category || "General",
    expiry: toDateOnly(row.expiry),
  };
}

function mapOrderItem(raw: unknown): OrderItem | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  return {
    productId: String(o.productId ?? ""),
    name: String(o.name ?? ""),
    qty: Number(o.qty ?? 0),
    unit: String(o.unit ?? "pcs"),
    unitPrice: Number(o.unitPrice ?? 0),
    total: Number(o.total ?? 0),
    raw: typeof o.raw === "string" ? o.raw : undefined,
  };
}

export function mapOrder(row: OrderRow): Order {
  const items = parseJsonArray(row.items)
    .map(mapOrderItem)
    .filter((i): i is OrderItem => Boolean(i));
  return {
    id: row.id,
    code: row.code,
    customerName: row.customer_name || "Customer",
    customerPhone: row.customer_phone || undefined,
    customerLang: (row.customer_lang || "hi-IN") as LangCode,
    items,
    total: Number(row.total) || 0,
    status: row.status as OrderStatus,
    notes: row.notes || undefined,
    customerText: row.customer_text || undefined,
    shopNote: row.shop_note || undefined,
    prism: (parseJsonObject(row.prism) as PrismSignals | null) || undefined,
    channel: (row.channel || "web") as Order["channel"],
    createdAt: toMillis(row.created_at),
  };
}

export function mapKhata(row: KhataRow): KhataEntry {
  return {
    id: row.id,
    customer: row.customer,
    amount: Number(row.amount) || 0,
    kind: row.kind === "payment" ? "payment" : "credit",
    note: row.note || undefined,
    createdAt: toMillis(row.created_at),
  };
}

function mapConversationRow(row: ConversationRow) {
  const draft = parseJsonObject(row.draft) as ChatDraft | null;
  return {
    id: row.id,
    storeId: row.store_id,
    channel: row.channel as ConversationChannel,
    externalKey: row.external_key,
    customerName: row.customer_name || "Customer",
    customerLang: (row.customer_lang || "hi-IN") as LangCode,
    draft,
    suggestions: parseJsonArray(row.suggestions).filter((s): s is string => typeof s === "string"),
    createdAt: toMillis(row.created_at),
    updatedAt: toMillis(row.updated_at),
  };
}

type ConversationChannel = "web" | "whatsapp";

export function mapMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    role: row.role === "customer" ? "customer" : "shop",
    kind: (row.kind as ChatMessage["kind"]) || "text",
    text: row.text,
    lang: (row.lang as LangCode) || undefined,
    prism: (parseJsonObject(row.prism) as PrismSignals | null) || undefined,
    orderId: row.order_id || undefined,
    ts: toMillis(row.created_at),
  };
}

/* ------------------------------------------------------------------ */
/* Stores                                                              */
/* ------------------------------------------------------------------ */

export interface StoreSnapshot {
  store: AuthStore;
  products: Product[];
  orders: Order[];
  khata: KhataEntry[];
}

export async function getStoreBySlug(slug: string): Promise<AuthStore | null> {
  const row = await q1<StoreRow>(`select * from stores where slug = $1`, [slug]);
  return row ? mapStore(row) : null;
}

export async function getStoreById(id: string): Promise<AuthStore | null> {
  const row = await q1<StoreRow>(`select * from stores where id = $1`, [id]);
  return row ? mapStore(row) : null;
}

export async function getStoreByWhatsAppPhoneNumberId(phoneNumberId: string): Promise<AuthStore | null> {
  const row = await q1<StoreRow>(
    `select * from stores where whatsapp_phone_number_id = $1 limit 1`,
    [phoneNumberId]
  );
  if (row) return mapStore(row);
  const envId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (envId && envId === phoneNumberId) {
    return q1<StoreRow>(`select * from stores where slug = 'demo'`).then((r) => (r ? mapStore(r) : null));
  }
  return null;
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "store";
}

async function uniqueSlug(base: string): Promise<string> {
  const root = slugify(base);
  let candidate = root;
  let n = 2;
  while (true) {
    const exists = await q1(`select 1 from stores where slug = $1`, [candidate]);
    if (!exists) return candidate;
    candidate = `${root}-${n++}`;
  }
}

export async function getStoreSnapshot(store: AuthStore): Promise<StoreSnapshot> {
  const productRows = await q<ProductRow>(
    `select * from products where store_id = $1 order by created_at asc, name asc`,
    [store.id]
  );
  const orderRows = await q<OrderRow>(
    `select * from orders where store_id = $1 order by created_at desc limit 500`,
    [store.id]
  );
  const khataRows = await q<KhataRow>(
    `select * from khata where store_id = $1 order by created_at desc limit 500`,
    [store.id]
  );
  return {
    store,
    products: productRows.map(mapProduct),
    orders: orderRows.map(mapOrder),
    khata: khataRows.map(mapKhata),
  };
}

export interface StoreSettingsPatch {
  name?: string;
  ownerLang?: LangCode;
  whatsappNumber?: string | null;
  whatsappPhoneNumberId?: string | null;
  whatsappNotifyNumber?: string | null;
}

export async function updateStoreSettings(
  storeId: string,
  patch: StoreSettingsPatch
): Promise<AuthStore | null> {
  const sets: string[] = [];
  const params: unknown[] = [storeId];
  let idx = 2;
  const add = (column: string, value: unknown) => {
    sets.push(`${column} = $${idx++}`);
    params.push(value);
  };
  if (patch.name !== undefined) add("name", patch.name);
  if (patch.ownerLang !== undefined) add("owner_lang", patch.ownerLang);
  if (patch.whatsappNumber !== undefined) add("whatsapp_number", patch.whatsappNumber);
  if (patch.whatsappPhoneNumberId !== undefined) add("whatsapp_phone_number_id", patch.whatsappPhoneNumberId);
  if (patch.whatsappNotifyNumber !== undefined) add("whatsapp_notify_number", patch.whatsappNotifyNumber);
  if (sets.length === 0) return getStoreById(storeId);
  sets.push("updated_at = now()");
  const row = await q1<StoreRow>(
    `update stores set ${sets.join(", ")} where id = $1 returning *`,
    params
  );
  return row ? mapStore(row) : null;
}

/* ------------------------------------------------------------------ */
/* Seeding                                                             */
/* ------------------------------------------------------------------ */

async function seedStoreContent(
  storeId: string,
  seedKind: "demo" | "catalog"
): Promise<void> {
  const seed = createSeedState();
  const idMap = new Map<string, string>();
  for (const p of seed.products) {
    const id = newId("pr_");
    idMap.set(p.id, id);
    await q(
      `insert into products (id, store_id, name, aliases, unit, price, stock, low_stock_at, category, expiry, embedding)
       values ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,null)`,
      [
        id,
        storeId,
        p.name,
        JSON.stringify(p.aliases),
        p.unit,
        p.price,
        p.stock,
        p.lowStockAt,
        p.category,
        p.expiry || null,
      ]
    );
  }

  if (seedKind === "demo") {
    for (const o of seed.orders) {
      const items = o.items.map((i) => ({ ...i, productId: idMap.get(i.productId) ?? i.productId }));
      await q(
        `insert into orders (id, store_id, code, customer_name, customer_lang, items, total, status, notes, customer_text, shop_note, prism, channel, created_at)
         values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12::jsonb,'demo',$13)`,
        [
          newId("ord_"),
          storeId,
          o.code,
          o.customerName,
          o.customerLang,
          JSON.stringify(items),
          o.total,
          o.status,
          o.notes || null,
          o.customerText || null,
          o.shopNote || null,
          o.prism ? JSON.stringify(o.prism) : null,
          new Date(o.createdAt).toISOString(),
        ]
      );
    }
    for (const k of seed.khata) {
      await q(
        `insert into khata (id, store_id, customer, amount, kind, note, created_at)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [
          newId("kh_"),
          storeId,
          k.customer,
          k.amount,
          k.kind,
          k.note || null,
          new Date(k.createdAt).toISOString(),
        ]
      );
    }
    await q(`update stores set next_order_no = $1 where id = $2`, [seed.seq.order, storeId]);
  }
}

export async function createStore({
  userId,
  name,
  slug,
  ownerLang = "hi-IN",
  seed = "catalog",
}: {
  userId?: string;
  name: string;
  slug?: string;
  ownerLang?: LangCode;
  seed?: "demo" | "catalog" | "empty";
}): Promise<AuthStore> {
  const id = newId("st_");
  const finalSlug = slug ? slugify(slug) : await uniqueSlug(name);
  const collision = await q1(`select 1 from stores where slug = $1`, [finalSlug]);
  const storeSlug = slug && collision ? await uniqueSlug(finalSlug) : finalSlug;
  const row = await q1<StoreRow>(
    `insert into stores (id, slug, name, owner_lang, next_order_no)
     values ($1,$2,$3,$4,$5) returning *`,
    [id, storeSlug, name.trim() || "My Kirana Store", ownerLang, seed === "demo" ? 1044 : 1000]
  );
  if (!row) throw new Error("Could not create store");
  if (userId) {
    await q(
      `insert into store_members (store_id, user_id, role) values ($1,$2,'owner')
       on conflict (store_id, user_id) do nothing`,
      [id, userId]
    );
  }
  if (seed !== "empty") {
    await seedStoreContent(id, seed === "demo" ? "demo" : "catalog");
  }
  return mapStore(row);
}

export async function resetStoreToDemo(storeId: string): Promise<void> {
  await q(`delete from conversations where store_id = $1`, [storeId]);
  await q(`delete from khata where store_id = $1`, [storeId]);
  await q(`delete from orders where store_id = $1`, [storeId]);
  await q(`delete from products where store_id = $1`, [storeId]);
  await q(`update stores set next_order_no = 1044, updated_at = now() where id = $1`, [storeId]);
  await seedStoreContent(storeId, "demo");
}

/* ------------------------------------------------------------------ */
/* Users & demo                                                        */
/* ------------------------------------------------------------------ */

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
}

export async function getUserByEmail(email: string): Promise<UserRow | null> {
  return q1<UserRow>(`select * from users where email = $1`, [email]);
}

export async function createUserWithStore({
  email,
  name,
  password,
  storeName,
  seed = "catalog",
}: {
  email: string;
  name: string;
  password: string;
  storeName: string;
  seed?: "demo" | "catalog" | "empty";
}): Promise<{ user: AuthUser; store: AuthStore }> {
  const userId = newId("usr_");
  const passwordHash = hashPassword(password);
  const row = await q1<UserRow>(
    `insert into users (id, email, name, password_hash) values ($1,$2,$3,$4) returning *`,
    [userId, email, name.trim() || "Shopkeeper", passwordHash]
  );
  if (!row) throw new Error("Could not create account");
  const store = await createStore({
    userId,
    name: storeName,
    ownerLang: "hi-IN",
    seed,
  });
  return { user: { id: row.id, email: row.email, name: row.name }, store };
}

export async function ensureDemoStore(): Promise<{ user: AuthUser; store: AuthStore }> {
  const demoEmail = "demo@shopline.app";
  let user = await getUserByEmail(demoEmail);
  if (!user) {
    const id = newId("usr_");
    await q(
      `insert into users (id, email, name, password_hash) values ($1,$2,$3,$4)
       on conflict (email) do nothing`,
      [id, demoEmail, "Shopline Demo", hashPassword(crypto.randomBytes(16).toString("hex"))]
    );
    user = await getUserByEmail(demoEmail);
  }
  if (!user) throw new Error("Could not create demo user");

  let storeRow = await q1<StoreRow>(`select * from stores where slug = 'demo'`);
  if (!storeRow) {
    const storeId = newId("st_");
    await q(
      `insert into stores (id, slug, name, owner_lang, next_order_no)
       values ($1,'demo','Sharma Kirana Store','hi-IN',1044)
       on conflict (slug) do nothing`,
      [storeId]
    );
    storeRow = await q1<StoreRow>(`select * from stores where slug = 'demo'`);
    if (storeRow) {
      await q(
        `insert into store_members (store_id, user_id, role) values ($1,$2,'owner')
         on conflict (store_id, user_id) do nothing`,
        [storeRow.id, user.id]
      );
      const hasProducts = await q1(`select 1 from products where store_id = $1 limit 1`, [storeRow.id]);
      if (!hasProducts) await seedStoreContent(storeRow.id, "demo");
    }
  }
  if (!storeRow) throw new Error("Could not create demo store");
  await q(
    `insert into store_members (store_id, user_id, role) values ($1,$2,'owner')
     on conflict (store_id, user_id) do nothing`,
    [storeRow.id, user.id]
  );
  return {
    user: { id: user.id, email: user.email, name: user.name },
    store: mapStore(storeRow),
  };
}

/* ------------------------------------------------------------------ */
/* Products                                                            */
/* ------------------------------------------------------------------ */

export async function listProducts(storeId: string): Promise<Product[]> {
  const rows = await q<ProductRow>(
    `select * from products where store_id = $1 order by created_at asc, name asc`,
    [storeId]
  );
  return rows.map(mapProduct);
}

export async function adjustProductStock(
  storeId: string,
  productId: string,
  delta: number
): Promise<Product | null> {
  const row = await q1<ProductRow>(
    `update products set stock = greatest(0, stock + $3), updated_at = now()
     where store_id = $1 and id = $2 returning *`,
    [storeId, productId, delta]
  );
  return row ? mapProduct(row) : null;
}

export interface NewProductInput {
  name: string;
  aliases: string[];
  unit: Unit | string;
  price: number;
  stock: number;
  lowStockAt: number;
  category: string;
  expiry?: string;
}

export async function insertProduct(storeId: string, input: NewProductInput): Promise<Product> {
  const row = await q1<ProductRow>(
    `insert into products (id, store_id, name, aliases, unit, price, stock, low_stock_at, category, expiry)
     values ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10) returning *`,
    [
      newId("pr_"),
      storeId,
      input.name,
      JSON.stringify(input.aliases),
      input.unit,
      input.price,
      input.stock,
      input.lowStockAt,
      input.category,
      input.expiry || null,
    ]
  );
  if (!row) throw new Error("Could not add product");
  return mapProduct(row);
}

export async function updateProductFields(
  storeId: string,
  productId: string,
  patch: { price?: number; stockDelta?: number; stock?: number; category?: string; expiry?: string | null }
): Promise<Product | null> {
  const sets: string[] = [];
  const params: unknown[] = [storeId, productId];
  let idx = 3;
  if (patch.price !== undefined) {
    sets.push(`price = $${idx++}`);
    params.push(patch.price);
  }
  if (patch.stock !== undefined) {
    sets.push(`stock = greatest(0, $${idx++})`);
    params.push(patch.stock);
  } else if (patch.stockDelta !== undefined) {
    sets.push(`stock = greatest(0, stock + $${idx++})`);
    params.push(patch.stockDelta);
  }
  if (patch.category !== undefined) {
    sets.push(`category = $${idx++}`);
    params.push(patch.category);
  }
  if (patch.expiry !== undefined) {
    sets.push(`expiry = $${idx++}`);
    params.push(patch.expiry);
  }
  if (sets.length === 0) {
    const row = await q1<ProductRow>(`select * from products where store_id=$1 and id=$2`, [storeId, productId]);
    return row ? mapProduct(row) : null;
  }
  sets.push("updated_at = now()", "embedding = null");
  const row = await q1<ProductRow>(
    `update products set ${sets.join(", ")} where store_id = $1 and id = $2 returning *`,
    params
  );
  return row ? mapProduct(row) : null;
}

export async function clearProductEmbedding(storeId: string, productId: string): Promise<void> {
  await q(`update products set embedding = null where store_id=$1 and id=$2`, [storeId, productId]);
}

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export async function createOrder(
  storeId: string,
  input: {
    code: string;
    customerName: string;
    customerPhone?: string;
    customerLang: LangCode;
    items: OrderItem[];
    total: number;
    notes?: string;
    customerText?: string;
    shopNote?: string;
    prism?: PrismSignals;
    channel?: "web" | "whatsapp" | "demo" | string;
    status?: OrderStatus;
  }
): Promise<Order> {
  const row = await q1<OrderRow>(
    `insert into orders (id, store_id, code, customer_name, customer_phone, customer_lang, items, total, status, notes, customer_text, shop_note, prism, channel)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13::jsonb,$14) returning *`,
    [
      newId("ord_"),
      storeId,
      input.code,
      input.customerName,
      input.customerPhone || null,
      input.customerLang,
      JSON.stringify(input.items),
      input.total,
      input.status || "confirmed",
      input.notes || null,
      input.customerText || null,
      input.shopNote || null,
      input.prism ? JSON.stringify(input.prism) : null,
      input.channel || "web",
    ]
  );
  if (!row) throw new Error("Could not create order");
  return mapOrder(row);
}

export async function updateOrderStatus(
  storeId: string,
  orderId: string,
  status: OrderStatus
): Promise<Order | null> {
  const row = await q1<OrderRow>(
    `update orders set status = $3 where store_id = $1 and id = $2 returning *`,
    [storeId, orderId, status]
  );
  return row ? mapOrder(row) : null;
}

export async function getNextOrderNumber(storeId: string): Promise<number> {
  const row = await q1<{ next_order_no: number }>(
    `select next_order_no from stores where id = $1`,
    [storeId]
  );
  return (Number(row?.next_order_no) || 1000) + 1;
}

export async function consumeNextOrderNumber(storeId: string): Promise<number> {
  const row = await q<{ next_order_no: number }>(
    `update stores set next_order_no = next_order_no + 1, updated_at = now()
     where id = $1 returning next_order_no`,
    [storeId]
  );
  return Number(row[0]?.next_order_no) || 1001;
}

export async function decrementStockForItems(storeId: string, items: OrderItem[]): Promise<void> {
  for (const item of items) {
    if (!item.productId) continue;
    await q(
      `update products set stock = greatest(0, stock - $3), updated_at = now()
       where store_id = $1 and id = $2`,
      [storeId, item.productId, item.qty]
    );
  }
}

/* ------------------------------------------------------------------ */
/* Khata                                                               */
/* ------------------------------------------------------------------ */

export async function insertKhataEntry(
  storeId: string,
  input: { customer: string; amount: number; kind: "credit" | "payment"; note?: string }
): Promise<KhataEntry> {
  const row = await q1<KhataRow>(
    `insert into khata (id, store_id, customer, amount, kind, note)
     values ($1,$2,$3,$4,$5,$6) returning *`,
    [newId("kh_"), storeId, input.customer, input.amount, input.kind, input.note || null]
  );
  if (!row) throw new Error("Could not add khata entry");
  return mapKhata(row);
}

/* ------------------------------------------------------------------ */
/* Conversations & messages                                            */
/* ------------------------------------------------------------------ */

export interface Conversation {
  id: string;
  storeId: string;
  channel: ConversationChannel;
  externalKey: string;
  customerName: string;
  customerLang: LangCode;
  draft: ChatDraft | null;
  suggestions: string[];
  createdAt: number;
  updatedAt: number;
}

export async function getOrCreateConversation(
  storeId: string,
  channel: ConversationChannel,
  externalKey: string
): Promise<Conversation> {
  const existing = await q1<ConversationRow>(
    `select * from conversations where store_id=$1 and channel=$2 and external_key=$3`,
    [storeId, channel, externalKey]
  );
  if (existing) return mapConversationRow(existing);
  const id = newId("cv_");
  await q(
    `insert into conversations (id, store_id, channel, external_key)
     values ($1,$2,$3,$4)
     on conflict (store_id, channel, external_key) do nothing`,
    [id, storeId, channel, externalKey]
  );
  const row = await q1<ConversationRow>(
    `select * from conversations where store_id=$1 and channel=$2 and external_key=$3`,
    [storeId, channel, externalKey]
  );
  if (!row) throw new Error("Could not create conversation");
  return mapConversationRow(row);
}

export async function getConversationMessages(conversationId: string, limit = 80): Promise<ChatMessage[]> {
  const rows = await q<MessageRow>(
    `select * from (
       select * from messages where conversation_id = $1 order by created_at desc limit $2
     ) t order by created_at asc`,
    [conversationId, limit]
  );
  return rows.map(mapMessage);
}

export async function getRecentHistory(
  conversationId: string,
  limit = 8
): Promise<{ from: "customer" | "shop"; text: string }[]> {
  const rows = await q<MessageRow>(
    `select * from (
       select * from messages
       where conversation_id = $1 and kind not in ('order_card','system')
       order by created_at desc limit $2
     ) t order by created_at asc`,
    [conversationId, limit]
  );
  return rows.map((m) => ({ from: m.role === "customer" ? "customer" : "shop", text: m.text }));
}

export async function appendConversationMessage(
  conversationId: string,
  msg: {
    role: "customer" | "shop";
    kind: ChatMessage["kind"];
    text: string;
    lang?: LangCode | string | null;
    prism?: PrismSignals | null;
    orderId?: string | null;
  }
): Promise<ChatMessage> {
  const row = await q1<MessageRow>(
    `insert into messages (id, conversation_id, role, kind, text, lang, prism, order_id)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8) returning *`,
    [
      newId("msg_"),
      conversationId,
      msg.role,
      msg.kind,
      msg.text,
      msg.lang || null,
      msg.prism ? JSON.stringify(msg.prism) : null,
      msg.orderId || null,
    ]
  );
  if (!row) throw new Error("Could not save message");
  await q(`update conversations set updated_at = now() where id = $1`, [conversationId]);
  return mapMessage(row);
}

export async function updateConversation(
  conversationId: string,
  patch: {
    draft?: ChatDraft | null;
    suggestions?: string[] | null;
    customerName?: string | null;
    customerLang?: LangCode | string | null;
  }
): Promise<void> {
  const sets: string[] = ["updated_at = now()"];
  const params: unknown[] = [conversationId];
  let idx = 2;
  if (patch.draft !== undefined) {
    sets.push(`draft = $${idx++}::jsonb`);
    params.push(patch.draft ? JSON.stringify(patch.draft) : null);
  }
  if (patch.suggestions !== undefined) {
    sets.push(`suggestions = $${idx++}::jsonb`);
    params.push(JSON.stringify(patch.suggestions ?? []));
  }
  if (patch.customerName !== undefined && patch.customerName) {
    sets.push(`customer_name = $${idx++}`);
    params.push(patch.customerName);
  }
  if (patch.customerLang !== undefined && patch.customerLang) {
    sets.push(`customer_lang = $${idx++}`);
    params.push(patch.customerLang);
  }
  await q(`update conversations set ${sets.join(", ")} where id = $1`, params);
}

export async function getConversationOrders(
  storeId: string,
  conversationId: string
): Promise<Order[]> {
  const rows = await q<OrderRow>(
    `select o.* from orders o
     where o.store_id = $1
       and o.id in (select order_id from messages where conversation_id = $2 and order_id is not null)
     order by o.created_at asc`,
    [storeId, conversationId]
  );
  return rows.map(mapOrder);
}

export async function resetConversation(conversationId: string): Promise<void> {
  await q(`delete from messages where conversation_id = $1`, [conversationId]);
  await q(
    `update conversations set draft = null, suggestions = '[]'::jsonb, updated_at = now() where id = $1`,
    [conversationId]
  );
}

/* ------------------------------------------------------------------ */
/* Rate limiting                                                       */
/* ------------------------------------------------------------------ */

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds = 60
): Promise<{ allowed: boolean; remaining: number }> {
  const windowStart = Math.floor(Date.now() / 1000 / windowSeconds) * windowSeconds;
  const rows = await q<{ count: number }>(
    `insert into rate_limits (key, window_start, count) values ($1,$2,1)
     on conflict (key) do update set
       count = case when rate_limits.window_start = excluded.window_start then rate_limits.count + 1 else 1 end,
       window_start = excluded.window_start
     returning count`,
    [key, windowStart]
  );
  const count = Number(rows[0]?.count) || 1;
  return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
}
