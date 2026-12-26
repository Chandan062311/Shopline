import { q, q1 } from "./db";
import { createEmbeddings } from "./sarvam";
import type { Product } from "./types";

function documentText(p: Product): string {
  return `title: ${p.name} | text: ${p.name}. aliases: ${p.aliases.join(", ")}. category: ${p.category}. unit: ${p.unit}`;
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

interface EmbeddingRow {
  id: string;
  embedding: unknown;
}

function mapEmbeddingRow(row: EmbeddingRow): number[] | null {
  if (Array.isArray(row.embedding)) return row.embedding as number[];
  if (typeof row.embedding === "string") {
    try {
      const parsed = JSON.parse(row.embedding);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

async function ensureEmbeddingsForStore(
  storeId: string,
  products: Product[]
): Promise<Map<string, number[]>> {
  const rows = await q<EmbeddingRow>(`select id, embedding from products where store_id = $1`, [storeId]);
  const map = new Map<string, number[]>();
  for (const row of rows) {
    const vec = mapEmbeddingRow(row);
    if (vec && vec.length > 0) map.set(row.id, vec);
  }
  const missing = products.filter((p) => !map.has(p.id));
  for (let i = 0; i < missing.length; i += 32) {
    const chunk = missing.slice(i, i + 32);
    try {
      const vectors = await createEmbeddings(chunk.map(documentText));
      for (let j = 0; j < chunk.length; j++) {
        const product = chunk[j];
        const vec = vectors[j];
        if (!vec || vec.length === 0) continue;
        map.set(product.id, vec);
        await q(`update products set embedding = $3::jsonb where store_id = $1 and id = $2`, [
          storeId,
          product.id,
          JSON.stringify(vec),
        ]);
      }
    } catch (err) {
      console.error("[semantic] embedding batch failed", err);
      break;
    }
  }
  return map;
}

/**
 * Semantic product search using Sarvam EmbeddingGemma 2.
 * Returns catalog products ranked by cosine similarity with a query phrase.
 */
export async function semanticProductSearch(
  storeId: string,
  products: Product[],
  query: string,
  options?: { topK?: number; minScore?: number }
): Promise<{ product: Product; score: number }[]> {
  const text = query.trim();
  if (!text) return [];
  const vectors = await ensureEmbeddingsForStore(storeId, products);
  let queryVec: number[] | undefined;
  try {
    const vectorsQuery = await createEmbeddings([`task: search result | query: ${text}`]);
    queryVec = vectorsQuery[0];
  } catch (err) {
    console.error("[semantic] query embedding failed", err);
    return [];
  }
  if (!queryVec) return [];
  const scored = products
    .map((product) => {
      const vec = vectors.get(product.id);
      return vec ? { product, score: cosine(queryVec!, vec) } : null;
    })
    .filter((x): x is { product: Product; score: number } => Boolean(x))
    .filter((x) => x.score >= (options?.minScore ?? 0))
    .sort((a, b) => b.score - a.score)
    .slice(0, options?.topK ?? 5);
  return scored;
}

/** Batch version for imports: embed all query texts in one Sarvam call. */
export async function semanticProductSearchMany(
  storeId: string,
  products: Product[],
  queries: string[],
  options?: { topK?: number; minScore?: number }
): Promise<{ product: Product; score: number }[][]> {
  if (queries.length === 0) return [];
  const vectors = await ensureEmbeddingsForStore(storeId, products);
  let queryVectors: number[][] = [];
  try {
    queryVectors = await createEmbeddings(
      queries.map((q) => `task: search result | query: ${q}`)
    );
  } catch (err) {
    console.error("[semantic] batch query embedding failed", err);
    return queries.map(() => []);
  }
  return queries.map((_, idx) => {
    const queryVec = queryVectors[idx];
    if (!queryVec) return [];
    return products
      .map((product) => {
        const vec = vectors.get(product.id);
        return vec ? { product, score: cosine(queryVec, vec) } : null;
      })
      .filter((x): x is { product: Product; score: number } => Boolean(x))
      .filter((x) => x.score >= (options?.minScore ?? 0))
      .sort((a, b) => b.score - a.score)
      .slice(0, options?.topK ?? 3);
  });
}

/** Returns true if there is at least one product embedding stored or embeddable. */
export async function storeHasEmbeddings(storeId: string): Promise<boolean> {
  const row = await q1(`select 1 from products where store_id = $1 and embedding is not null limit 1`, [
    storeId,
  ]);
  return Boolean(row);
}
