import { getAuth, unauthorized } from "@/lib/auth";
import { listProducts } from "@/lib/repo";
import { semanticProductSearch } from "@/lib/semantic";
import { errorResponse } from "@/lib/sarvam";
import type { Product } from "@/lib/types";

export const maxDuration = 60;

function lexicalMatches(products: Product[], query: string): Product[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter((t) => t.length > 1);
  return products
    .map((p) => {
      const haystack = `${p.name} ${p.category} ${p.aliases.join(" ")}`.toLowerCase();
      if (haystack.includes(q)) return { p, score: 1 };
      const hits = tokens.filter((t) => haystack.includes(t)).length;
      return { p, score: hits / Math.max(1, tokens.length) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);
}

export async function GET(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const query = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 200);
    const products = await listProducts(auth.store.id);
    if (!query) return Response.json({ ok: true, products, semantic: false });

    const lexical = lexicalMatches(products, query);
    let semanticHits: { product: Product; score: number }[] = [];
    try {
      semanticHits = await semanticProductSearch(auth.store.id, products, query, {
        topK: 24,
        minScore: 0.18,
      });
    } catch (err) {
      console.error("[search] semantic search failed, using lexical only", err);
    }

    const byId = new Map<string, Product>();
    for (const p of lexical.slice(0, 20)) byId.set(p.id, p);
    for (const hit of semanticHits) {
      if (!byId.has(hit.product.id)) byId.set(hit.product.id, hit.product);
    }
    for (const p of products) {
      if (byId.size >= 40) break;
      if (!byId.has(p.id) && lexicalMatches([p], query).length) byId.set(p.id, p);
    }

    return Response.json({
      ok: true,
      products: [...byId.values()].slice(0, 30),
      semantic: semanticHits.length > 0,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
