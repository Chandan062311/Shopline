import { getAuth, unauthorized } from "@/lib/auth";
import {
  matchExistingProductByName,
  normalizeUnit,
  tokenize,
} from "@/lib/catalog";
import {
  insertProduct,
  listProducts,
  updateProductFields,
} from "@/lib/repo";
import { semanticProductSearchMany } from "@/lib/semantic";
import { SarvamError, errorResponse } from "@/lib/sarvam";
import type { Product, Unit } from "@/lib/types";

export const maxDuration = 60;

interface ImportRow {
  name?: string;
  unit?: string | null;
  stock?: number | string | null;
  price?: number | string | null;
}

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json()) as { rows?: ImportRow[] };
    if (!Array.isArray(body.rows) || body.rows.length === 0) {
      throw new SarvamError("No rows to import.", 400, "empty_import");
    }
    if (body.rows.length > 500) {
      throw new SarvamError("Too many rows in one import (max 500).", 400, "too_many_rows");
    }

    const rows = body.rows
      .map((r) => ({
        name: String(r.name ?? "").trim().slice(0, 120),
        unit: r.unit ?? null,
        stock: Math.max(0, Number(r.stock) || 0),
        price: Math.max(0, Number(r.price) || 0),
      }))
      .filter((r) => r.name.length > 0);
    if (rows.length === 0) throw new SarvamError("No valid product names found.", 400, "empty_import");

    const products = await listProducts(auth.store.id);
    const lexicalMatches = rows.map((row) => matchExistingProductByName(row.name, products));

    // EmbeddingGemma 2 semantic fallback for names that didn't match lexically.
    const unmatchedIdx = rows
      .map((row, i) => ({ row, i, match: lexicalMatches[i] }))
      .filter((x) => !x.match && x.row.name.length >= 3);
    const semanticByIndex = new Map<number, Product>();
    if (unmatchedIdx.length > 0 && products.length > 0) {
      try {
        const results = await semanticProductSearchMany(
          auth.store.id,
          products,
          unmatchedIdx.map((x) => x.row.name),
          { topK: 2, minScore: 0 }
        );
        unmatchedIdx.forEach((item, j) => {
          const matches = results[j] ?? [];
          const top = matches[0];
          const second = matches[1];
          if (
            top &&
            top.score >= 0.86 &&
            (!second || top.score - second.score >= 0.05)
          ) {
            semanticByIndex.set(item.i, top.product);
          }
        });
      } catch (err) {
        console.error("[import] semantic matching failed", err);
      }
    }

    let added = 0;
    let updated = 0;
    const resultProducts = [...products];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const existing = lexicalMatches[i] ?? semanticByIndex.get(i) ?? null;
      if (existing) {
        const patch: Parameters<typeof updateProductFields>[2] = {};
        if (row.price > 0) patch.price = row.price;
        if (row.stock > 0) patch.stockDelta = row.stock;
        const changed = await updateProductFields(auth.store.id, existing.id, patch);
        if (changed) {
          const idx = resultProducts.findIndex((p) => p.id === existing.id);
          if (idx >= 0) resultProducts[idx] = changed;
          updated += 1;
        }
      } else {
        const unit = (normalizeUnit(row.unit) ?? "pcs") as Unit;
        const aliases = [...new Set(tokenize(row.name))].filter((t) => t.length > 1).slice(0, 8);
        const created = await insertProduct(auth.store.id, {
          name: row.name,
          aliases,
          unit,
          price: row.price,
          stock: row.stock,
          lowStockAt: Math.max(1, Math.round(row.stock * 0.35)),
          category: "Imported",
        });
        resultProducts.push(created);
        added += 1;
      }
    }

    return Response.json({ ok: true, added, updated, products: resultProducts });
  } catch (err) {
    return errorResponse(err);
  }
}
