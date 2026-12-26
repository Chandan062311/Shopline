import { getAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/sarvam";

export async function GET() {
  try {
    const auth = await getAuth();
    if (!auth) return Response.json({ authenticated: false });
    return Response.json({
      authenticated: true,
      user: auth.user,
      store: {
        id: auth.store.id,
        slug: auth.store.slug,
        name: auth.store.name,
        ownerLang: auth.store.ownerLang,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
