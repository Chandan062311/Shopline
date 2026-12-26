import type { Product, Unit } from "./types";

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenize(input: string): string[] {
  return normalizeText(input)
    .split(" ")
    .filter((t) => t.length > 0);
}

const STOP = new Set([
  "ka",
  "ki",
  "ke",
  "ek",
  "do",
  "din",
  "bhej",
  "do",
  "de",
  "dena",
  "deni",
  "denge",
  "mujhe",
  "chahiye",
  "bhaiya",
  "did",
  "didi",
  "anna",
  "a",
  "and",
  "of",
  "the",
  "one",
  "two",
  "packet",
  "pack",
  "kilo",
  "liter",
  "litre",
  "wala",
  "wali",
]);

function tokensMatch(r: string, c: string): boolean {
  if (r === c) return true;
  // Numbers, units-ish and very short tokens must match exactly ("1" must not
  // fuzzy-match "100g").
  if (r.length < 3 || c.length < 3 || /^\d+$/.test(r) || /^\d+$/.test(c)) return false;
  return (
    (c.length >= 4 && (r.startsWith(c) || c.startsWith(r))) ||
    (c.length >= 5 && r.includes(c)) ||
    (c.length >= 5 && c.includes(r))
  );
}

export function matchScore(raw: string, product: Product): number {
  const rawTokens = tokenize(raw).filter((t) => !STOP.has(t));
  if (rawTokens.length === 0) return 0;

  const candidates = [product.name, ...product.aliases].map((s) => tokenize(s));
  let best = 0;
  for (const candTokens of candidates) {
    if (candTokens.length === 0) continue;
    let hits = 0;
    for (const c of candTokens) {
      if (STOP.has(c)) continue;
      if (rawTokens.some((r) => tokensMatch(r, c))) {
        hits += 1;
      }
    }
    const presence = hits / Math.max(candTokens.filter((c) => !STOP.has(c)).length || 1, 1);
    const rawCoverage = hits / rawTokens.length;
    const score = Math.min(1, presence * 0.6 + rawCoverage * 0.4);
    if (score > best) best = score;
  }
  return best;
}

export function candidatesFor(raw: string, products: Product[]): Product[] {
  return products
    .map((p) => ({ p, score: matchScore(raw, p) }))
    .filter((x) => x.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);
}

/**
 * Conservative matching used when importing a rate list / invoice: compares the
 * extracted name only against existing product NAMES (never broad aliases like
 * "milk" or "biscuit") and refuses ambiguous ties.
 */
export function matchExistingProductByName(name: string, products: Product[]): Product | null {
  const rawTokens = tokenize(name);
  if (rawTokens.length === 0) return null;

  const scored = products
    .map((p) => {
      const prodTokens = tokenize(p.name);
      if (prodTokens.length === 0) return { p, score: 0 };
      const hits = prodTokens.filter((c) => rawTokens.some((r) => tokensMatch(r, c))).length;
      const rawHits = rawTokens.filter((r) => prodTokens.some((c) => tokensMatch(r, c))).length;
      const presence = hits / prodTokens.length;
      const coverage = rawHits / rawTokens.length;
      return { p, score: (presence + coverage) / 2 };
    })
    .filter((x) => x.score >= 0.6)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return null;
  if (scored.length === 1 || scored[0].score - scored[1].score >= 0.1) {
    return scored[0].p;
  }
  return null;
}

export function normalizeUnit(unit: string | null | undefined): Unit | null {
  if (!unit) return null;
  const u = unit.trim().toLowerCase();
  if (["kg", "kilo", "kilogram", "kgs", "किलो", "kilo gram", "किलोग्राम"].includes(u)) return "kg";
  if (["g", "gm", "gram", "grams", "ग्राम"].includes(u)) return "g";
  if (["l", "ltr", "litre", "liter", "liters", "litres", "लीटर"].includes(u)) return "L";
  if (["ml", "millilitre", "milliliter", "मिली"].includes(u)) return "ml";
  if (["pcs", "pc", "piece", "pieces", "नग", "nos", "no"].includes(u)) return "pcs";
  if (["pack", "packet", "pkt", "packets", "packets", "पैकेट"].includes(u)) return "pack";
  if (["dozen", "darjan", "dozens", "दर्जन"].includes(u)) return "dozen";
  return null;
}

export function formatMoney(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  const s = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `₹${s}`;
}

export function qtyLabel(qty: number, unit: string): string {
  return `${Number.isInteger(qty) ? qty : qty.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")} ${unit}`;
}

export function todayStart(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function khataBalances(entries: { customer: string; amount: number; kind: string }[]) {
  const map = new Map<string, number>();
  for (const e of entries) {
    const prev = map.get(e.customer) ?? 0;
    map.set(e.customer, prev + (e.kind === "credit" ? e.amount : -e.amount));
  }
  return [...map.entries()]
    .filter(([, balance]) => balance !== 0)
    .map(([customer, balance]) => ({ customer, balance: Math.round(balance * 100) / 100 }))
    .sort((a, b) => b.balance - a.balance);
}
