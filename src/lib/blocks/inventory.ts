import { normalizeUnit, tokenize } from "../catalog";
import {
  adjustProductStock,
  deleteProduct,
  getProduct,
  getStockMovements,
  insertProduct,
  listProducts,
  updateProductFields,
  type StockMovement,
} from "../repo";
import { SarvamError } from "../sarvam";
import type { Product, Unit } from "../types";

export const UNITS: Unit[] = ["kg", "g", "L", "ml", "pcs", "pack", "dozen"];

export interface CreateProductBlockInput {
  name?: string;
  aliases?: string[];
  unit?: string;
  price?: number;
  stock?: number;
  lowStockAt?: number;
  category?: string;
  expiry?: string;
  barcode?: string;
}

export interface UpdateProductBlockInput {
  name?: string;
  aliases?: string[];
  unit?: string;
  lowStockAt?: number;
  barcode?: string | null;
  stockDelta?: number;
  stock?: number;
  price?: number;
  category?: string;
  expiry?: string | null;
  reason?: string;
  source?: string;
}

function cleanAliases(aliases: unknown, name: string): string[] {
  if (Array.isArray(aliases)) {
    return aliases.map((a) => String(a).trim()).filter(Boolean).slice(0, 20);
  }
  return [...new Set(tokenize(name))];
}

function cleanUnit(unit: unknown, fallback: Unit = "pcs"): Unit {
  if (typeof unit === "string" && UNITS.includes(unit as Unit)) return unit as Unit;
  return normalizeUnit(typeof unit === "string" ? unit : null) ?? fallback;
}

function validateExpiry(expiry: unknown): string | null | undefined {
  if (expiry === undefined) return undefined;
  if (expiry === null || expiry === "") return null;
  if (typeof expiry === "string" && /^\d{4}-\d{2}-\d{2}$/.test(expiry)) return expiry;
  throw new SarvamError("Invalid expiry date.", 400, "invalid_expiry");
}

/** Inventory block — create a product with validated input. */
export async function createProductBlock(
  storeId: string,
  raw: CreateProductBlockInput
): Promise<Product> {
  const name = (raw.name ?? "").trim().slice(0, 120);
  if (!name) throw new SarvamError("Product name is required.", 400, "missing_name");
  const price = Number(raw.price) || 0;
  const stock = Number(raw.stock) || 0;
  if (price < 0 || stock < 0) {
    throw new SarvamError("Invalid price or stock.", 400, "invalid_numbers");
  }
  const lowStockAt = Math.max(0, Number(raw.lowStockAt) || 1);
  const expiry = validateExpiry(raw.expiry);
  const barcode = (raw.barcode ?? "").trim().slice(0, 80) || undefined;

  return insertProduct(storeId, {
    name,
    aliases: cleanAliases(raw.aliases, name),
    unit: cleanUnit(raw.unit),
    price,
    stock,
    lowStockAt,
    category: (raw.category ?? "General").trim().slice(0, 60) || "General",
    expiry: expiry || undefined,
    barcode,
  });
}

/** Inventory block — update fields, price, barcode or stock. Stock changes are audited. */
export async function updateProductBlock(
  storeId: string,
  productId: string,
  raw: UpdateProductBlockInput
): Promise<Product> {
  const existing = await getProduct(storeId, productId);
  if (!existing) throw new SarvamError("Product not found.", 404, "product_not_found");

  const patch: Parameters<typeof updateProductFields>[2] = {};
  if (typeof raw.name === "string") {
    const name = raw.name.trim().slice(0, 120);
    if (!name) throw new SarvamError("Product name cannot be empty.", 400, "invalid_name");
    patch.name = name;
    patch.aliases = cleanAliases(raw.aliases, name);
  } else if (Array.isArray(raw.aliases)) {
    patch.aliases = cleanAliases(raw.aliases, existing.name);
  }
  if (typeof raw.unit === "string") patch.unit = cleanUnit(raw.unit, existing.unit);
  if (raw.lowStockAt !== undefined) {
    const low = Number(raw.lowStockAt);
    if (!Number.isFinite(low) || low < 0) {
      throw new SarvamError("Invalid low-stock level.", 400, "invalid_low_stock");
    }
    patch.lowStockAt = low;
  }
  if (raw.barcode !== undefined) {
    patch.barcode =
      raw.barcode === null ? null : String(raw.barcode).trim().slice(0, 80) || null;
  }
  if (raw.stockDelta !== undefined) {
    const delta = Number(raw.stockDelta);
    if (!Number.isFinite(delta)) {
      throw new SarvamError("Invalid stock change.", 400, "invalid_stock");
    }
    patch.stockDelta = delta;
  }
  if (raw.stock !== undefined) {
    const stock = Number(raw.stock);
    if (!Number.isFinite(stock) || stock < 0) {
      throw new SarvamError("Invalid stock value.", 400, "invalid_stock");
    }
    patch.stock = stock;
  }
  if (raw.price !== undefined) {
    const price = Number(raw.price);
    if (!Number.isFinite(price) || price < 0) {
      throw new SarvamError("Invalid price.", 400, "invalid_price");
    }
    patch.price = price;
  }
  if (typeof raw.category === "string") {
    patch.category = raw.category.trim().slice(0, 60) || "General";
  }
  const expiry = validateExpiry(raw.expiry);
  if (expiry !== undefined) patch.expiry = expiry;
  if (typeof raw.reason === "string") patch.movementReason = raw.reason.slice(0, 80);
  if (typeof raw.source === "string") patch.movementSource = raw.source.slice(0, 40);

  const updated = await updateProductFields(storeId, productId, patch);
  if (!updated) throw new SarvamError("Product not found.", 404, "product_not_found");
  return updated;
}

export async function deleteProductBlock(storeId: string, productId: string): Promise<void> {
  const removed = await deleteProduct(storeId, productId);
  if (!removed) throw new SarvamError("Product not found.", 404, "product_not_found");
}

/** Inventory block — quick stock adjustment with a movement record. */
export async function adjustStockBlock(
  storeId: string,
  productId: string,
  delta: number,
  opts?: { reason?: string; source?: string }
): Promise<Product> {
  if (!Number.isFinite(delta)) {
    throw new SarvamError("Invalid stock change.", 400, "invalid_stock");
  }
  const product = await adjustProductStock(storeId, productId, delta, opts);
  if (!product) throw new SarvamError("Product not found.", 404, "product_not_found");
  return product;
}

export async function getStockMovementsBlock(
  storeId: string,
  limit = 60
): Promise<StockMovement[]> {
  return getStockMovements(storeId, limit);
}

export interface InventoryOverviewBlock {
  products: Product[];
  lowStock: Product[];
  outOfStock: Product[];
  totalStockValue: number;
}

/** Read block for inventory dashboards/agents. */
export async function inventoryOverviewBlock(storeId: string): Promise<InventoryOverviewBlock> {
  const products = await listProducts(storeId);
  const lowStock = products.filter((p) => p.stock <= p.lowStockAt);
  const outOfStock = products.filter((p) => p.stock <= 0);
  const totalStockValue =
    Math.round(products.reduce((sum, p) => sum + p.stock * p.price, 0) * 100) / 100;
  return { products, lowStock, outOfStock, totalStockValue };
}
