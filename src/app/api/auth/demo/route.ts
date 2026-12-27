import { clientIp, createSession, setSessionCookie } from "@/lib/auth";
import { checkRateLimit, ensureDemoStore } from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";

export async function POST(request: Request) {
  try {
    const limit = await checkRateLimit(`demo:${clientIp(request)}`, 60, 60);
    if (!limit.allowed) {
      throw new SarvamError("Too many demo requests. Please wait a moment.", 429, "rate_limited");
    }
    const { user, store } = await ensureDemoStore();
    const token = await createSession(user.id, store.id);
    await setSessionCookie(token);
    return Response.json({
      ok: true,
      user,
      store: { id: store.id, slug: store.slug, name: store.name, ownerLang: store.ownerLang },
      demo: true,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
