import crypto from "node:crypto";
import { cookies } from "next/headers";
import { q, q1 } from "./db";
import type { LangCode } from "./types";

export const SESSION_COOKIE = "shopline_session";
const SESSION_DAYS = 30;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthStore {
  id: string;
  slug: string;
  name: string;
  ownerLang: LangCode;
  nextOrderNo: number;
  whatsappNumber: string | null;
  whatsappPhoneNumberId: string | null;
  whatsappNotifyNumber: string | null;
  whatsappAccessTokenSet: boolean;
  whatsappAppSecretSet: boolean;
  voiceAgentToken: string | null;
  voiceCloneId: string | null;
  voiceCloneLang: string | null;
}

export interface AuthContext {
  sessionId: string;
  user: AuthUser;
  store: AuthStore;
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function tokenHash(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, storeId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  await q(
    `insert into sessions (id, user_id, store_id, expires_at)
     values ($1, $2, $3, now() + ($4 || ' days')::interval)`,
    [tokenHash(token), userId, storeId, String(SESSION_DAYS)]
  );
  return token;
}

export async function deleteSessionByToken(token: string): Promise<void> {
  await q(`delete from sessions where id = $1`, [tokenHash(token)]);
}

export async function setSessionCookie(token: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

interface SessionRow {
  id: string;
  user_id: string;
  store_id: string | null;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
}

interface StoreAuthRow {
  id: string;
  slug: string;
  name: string;
  owner_lang: string;
  next_order_no: number;
  whatsapp_number: string | null;
  whatsapp_phone_number_id: string | null;
  whatsapp_notify_number: string | null;
  whatsapp_access_token_enc?: string | null;
  whatsapp_app_secret_enc?: string | null;
  voice_agent_token?: string | null;
  voice_clone_id?: string | null;
  voice_clone_lang?: string | null;
}

export function mapAuthStore(row: StoreAuthRow): AuthStore {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    ownerLang: (row.owner_lang || "hi-IN") as LangCode,
    nextOrderNo: Number(row.next_order_no) || 1001,
    whatsappNumber: row.whatsapp_number || null,
    whatsappPhoneNumberId: row.whatsapp_phone_number_id || null,
    whatsappNotifyNumber: row.whatsapp_notify_number || null,
    whatsappAccessTokenSet: Boolean(row.whatsapp_access_token_enc),
    whatsappAppSecretSet: Boolean(row.whatsapp_app_secret_enc),
    voiceAgentToken: row.voice_agent_token || null,
    voiceCloneId: row.voice_clone_id || null,
    voiceCloneLang: row.voice_clone_lang || null,
  };
}

export async function getAuth(): Promise<AuthContext | null> {
  try {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (!token) return null;

    const session = await q1<SessionRow>(
      `select id, user_id, store_id from sessions where id = $1 and expires_at > now()`,
      [tokenHash(token)]
    );
    if (!session) return null;

    const user = await q1<UserRow>(
      `select id, email, name from users where id = $1`,
      [session.user_id]
    );
    if (!user) return null;

    let storeRow: StoreAuthRow | null = null;
    if (session.store_id) {
      const member = await q1(
        `select 1 from store_members where store_id = $1 and user_id = $2`,
        [session.store_id, user.id]
      );
      if (member) {
        storeRow = await q1<StoreAuthRow>(`select * from stores where id = $1`, [session.store_id]);
      }
    }
    if (!storeRow) {
      storeRow = await q1<StoreAuthRow>(
        `select st.* from stores st
         join store_members m on m.store_id = st.id
         where m.user_id = $1
         order by st.created_at asc limit 1`,
        [user.id]
      );
      if (storeRow) {
        await q(`update sessions set store_id = $1 where id = $2`, [storeRow.id, session.id]);
      }
    }
    if (!storeRow) return null;

    return {
      sessionId: session.id,
      user: { id: user.id, email: user.email, name: user.name },
      store: mapAuthStore(storeRow),
    };
  } catch {
    return null;
  }
}

export function unauthorized(): Response {
  return Response.json({ error: "Please sign in to continue." }, { status: 401 });
}

export function clientIp(request: Request): string {
  const headers = request.headers;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return headers.get("x-real-ip") || "unknown";
}
