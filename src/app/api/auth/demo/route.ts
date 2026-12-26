import { createSession, setSessionCookie } from "@/lib/auth";
import { ensureDemoStore } from "@/lib/repo";
import { errorResponse } from "@/lib/sarvam";

export async function POST() {
  try {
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
