import { getAuth, unauthorized } from "@/lib/auth";
import { tokenize } from "@/lib/catalog";
import { insertProduct, listProducts } from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";
import type { Unit } from "@/lib/types";

const UNITS: Unit[] = ["kg", "g", "L", "ml", "pcs", "pack", "dozen"];

export async function GET() {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    return Response.json({ ok: true, products: await listProducts(auth.store.id) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json()) as {
      name?: string;
      aliases?: string[];
      unit?: string;
      price?: number;
      stock?: number;
      lowStockAt?: number;
      category?: string;
      expiry?: string;
      barcode?: string;
    };
    const name = (body.name ?? "").trim().slice(0, 120);
    if (!name) throw new SarvamError("Product name is required.", 400, "missing_name");
    const unit = (UNITS.includes(body.unit as Unit) ? body.unit : "pcs") as Unit;
    const price = Number(body.price) || 0;
    const stock = Number(body.stock) || 0;
    if (price < 0 || stock < 0) throw new SarvamError("Invalid price or stock.", 400, "invalid_numbers");
    const aliases = Array.isArray(body.aliases)
      ? body.aliases.map((a) => String(a).trim()).filter(Boolean)
      : [...new Set(tokenize(name))];
    const product = await insertProduct(auth.store.id, {
      name,
      aliases,
      unit,
      price,
      stock,
      lowStockAt: Math.max(0, Number(body.lowStockAt) || 1),
      category: (body.category ?? "General").trim().slice(0, 60) || "General",
      expiry: /^\d{4}-\d{2}-\d{2}$/.test(body.expiry || "") ? body.expiry : undefined,
      barcode: (body.barcode ?? "").trim().slice(0, 80) || undefined,
    });
    return Response.json({ ok: true, product });
  } catch (err) {
    return errorResponse(err);
  }
}
