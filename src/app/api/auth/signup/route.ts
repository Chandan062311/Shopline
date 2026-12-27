import { clientIp, createSession, normalizeEmail, setSessionCookie } from "@/lib/auth";
import { checkRateLimit, getUserByEmail, createUserWithStore } from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";

export async function POST(request: Request) {
  try {
    const signupLimit = await checkRateLimit(`signup:${clientIp(request)}`, 8, 60);
    if (!signupLimit.allowed) {
      throw new SarvamError("Too many sign-up attempts. Please wait a minute.", 429, "rate_limited");
    }
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      name?: string;
      storeName?: string;
    };
    const email = normalizeEmail(body.email ?? "");
    const password = body.password ?? "";
    const name = (body.name ?? "").trim();
    const storeName = (body.storeName ?? "").trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new SarvamError("Please enter a valid email address.", 400, "invalid_email");
    }
    if (password.length < 6) {
      throw new SarvamError("Password must be at least 6 characters.", 400, "weak_password");
    }
    if (storeName.length < 2) {
      throw new SarvamError("Please enter your store name.", 400, "missing_store_name");
    }

    const existing = await getUserByEmail(email);
    if (existing) {
      throw new SarvamError("An account with this email already exists. Please sign in.", 409, "email_taken");
    }

    const { user, store } = await createUserWithStore({
      email,
      name: name || "Shopkeeper",
      password,
      storeName,
      seed: "empty",
    });
    const token = await createSession(user.id, store.id);
    await setSessionCookie(token);

    return Response.json({
      ok: true,
      user,
      store: { id: store.id, slug: store.slug, name: store.name, ownerLang: store.ownerLang },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
