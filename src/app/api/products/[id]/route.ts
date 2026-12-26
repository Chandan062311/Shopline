import { getAuth, unauthorized } from "@/lib/auth";
import { normalizeUnit, tokenize } from "@/lib/catalog";
import { deleteProduct, getProduct, updateProductFields } from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";
import type { Unit } from "@/lib/types";

const UNITS: Unit[] = ["kg", "g", "L", "ml", "pcs", "pack", "dozen"];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const { id } = await params;
    const existing = await getProduct(auth.store.id, id);
    if (!existing) throw new SarvamError("Product not found.", 404, "product_not_found");

    const body = (await request.json()) as {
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
    };
    const patch: Parameters<typeof updateProductFields>[2] = {};

    if (typeof body.name === "string") {
      const name = body.name.trim().slice(0, 120);
      if (!name) throw new SarvamError("Product name cannot be empty.", 400, "invalid_name");
      patch.name = name;
      patch.aliases = Array.isArray(body.aliases)
        ? body.aliases.map((a) => String(a).trim()).filter(Boolean)
        : [...new Set(tokenize(name))];
    } else if (Array.isArray(body.aliases)) {
      patch.aliases = body.aliases.map((a) => String(a).trim()).filter(Boolean);
    }
    if (typeof body.unit === "string") {
      const unit = UNITS.includes(body.unit as Unit) ? (body.unit as Unit) : normalizeUnit(body.unit);
      if (unit) patch.unit = unit;
    }
    if (body.lowStockAt !== undefined) {
      const low = Number(body.lowStockAt);
      if (!Number.isFinite(low) || low < 0) throw new SarvamError("Invalid low-stock level.", 400, "invalid_low_stock");
      patch.lowStockAt = low;
    }
    if (body.barcode !== undefined) {
      patch.barcode =
        body.barcode === null ? null : String(body.barcode).trim().slice(0, 80) || null;
    }
    if (body.stockDelta !== undefined) {
      const delta = Number(body.stockDelta);
      if (!Number.isFinite(delta)) throw new SarvamError("Invalid stock change.", 400, "invalid_stock");
      patch.stockDelta = delta;
    }
    if (body.stock !== undefined) {
      const stock = Number(body.stock);
      if (!Number.isFinite(stock) || stock < 0) {
        throw new SarvamError("Invalid stock value.", 400, "invalid_stock");
      }
      patch.stock = stock;
    }
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0) {
        throw new SarvamError("Invalid price.", 400, "invalid_price");
      }
      patch.price = price;
    }
    if (typeof body.category === "string") patch.category = body.category.trim().slice(0, 60) || "General";
    if (body.expiry !== undefined) {
      if (body.expiry === null || body.expiry === "") patch.expiry = null;
      else if (/^\d{4}-\d{2}-\d{2}$/.test(body.expiry)) patch.expiry = body.expiry;
      else throw new SarvamError("Invalid expiry date.", 400, "invalid_expiry");
    }
    if (typeof body.reason === "string") patch.movementReason = body.reason.slice(0, 80);
    if (typeof body.source === "string") patch.movementSource = body.source.slice(0, 40);

    const product = await updateProductFields(auth.store.id, id, patch);
    if (!product) throw new SarvamError("Product not found.", 404, "product_not_found");
    return Response.json({ ok: true, product });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const { id } = await params;
    const removed = await deleteProduct(auth.store.id, id);
    if (!removed) throw new SarvamError("Product not found.", 404, "product_not_found");
    return Response.json({ ok: true, deleted: id });
  } catch (err) {
    return errorResponse(err);
  }
}
