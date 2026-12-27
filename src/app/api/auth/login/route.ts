import {
  clientIp,
  createSession,
  normalizeEmail,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { checkRateLimit, getStoreById, getUserByEmail } from "@/lib/repo";
import { q1 } from "@/lib/db";
import { SarvamError, errorResponse } from "@/lib/sarvam";

export async function POST(request: Request) {
  try {
    const loginLimit = await checkRateLimit(`login:${clientIp(request)}`, 15, 60);
    if (!loginLimit.allowed) {
      throw new SarvamError("Too many sign-in attempts. Please wait a minute.", 429, "rate_limited");
    }
    const body = (await request.json()) as { email?: string; password?: string };
    const email = normalizeEmail(body.email ?? "");
    const password = body.password ?? "";
    if (!email || !password) {
      throw new SarvamError("Email and password are required.", 400, "missing_credentials");
    }

    const user = await getUserByEmail(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      throw new SarvamError("Wrong email or password.", 401, "invalid_credentials");
    }

    const membership = await q1<{ store_id: string }>(
      `select store_id from store_members where user_id = $1 order by created_at asc limit 1`,
      [user.id]
    );
    let storeId = membership?.store_id;
    if (!storeId) {
      // Orphan account: give it a store so the console always has somewhere to land.
      const { createStore } = await import("@/lib/repo");
      const store = await createStore({
        userId: user.id,
        name: `${user.name || "My"} Kirana`,
        seed: "catalog",
      });
      storeId = store.id;
    }
    const store = await getStoreById(storeId);
    if (!store) throw new SarvamError("Store not found for this account.", 500, "store_missing");

    const token = await createSession(user.id, store.id);
    await setSessionCookie(token);

    return Response.json({
      ok: true,
      user: { id: user.id, email: user.email, name: user.name },
      store: { id: store.id, slug: store.slug, name: store.name, ownerLang: store.ownerLang },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
