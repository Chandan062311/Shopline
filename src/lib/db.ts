import crypto from "node:crypto";
import { Pool, type QueryResultRow } from "pg";

const globalForPg = globalThis as unknown as { __shoplinePool?: Pool };

export function getPool(): Pool {
  if (!globalForPg.__shoplinePool) {
    const connectionString =
      process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured.");
    }
    globalForPg.__shoplinePool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 6,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
    });
  }
  return globalForPg.__shoplinePool;
}

export async function q<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await getPool().query<T>(text, params as never[]);
  return result.rows;
}

export async function q1<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

export function newId(prefix = ""): string {
  return `${prefix}${crypto.randomUUID()}`;
}

export function toMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : Date.now();
  }
  return Date.now();
}

export function toDateOnly(value: unknown): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string") return value.slice(0, 10);
  return undefined;
}
