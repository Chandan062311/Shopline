import { getAuth, unauthorized } from "@/lib/auth";
import { getStockMovementsBlock } from "@/lib/blocks";
import { errorResponse } from "@/lib/sarvam";

export async function GET(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const limitRaw = Number(new URL(request.url).searchParams.get("limit") || 60);
    const movements = await getStockMovementsBlock(
      auth.store.id,
      Number.isFinite(limitRaw) ? Math.min(200, Math.max(1, Math.round(limitRaw))) : 60
    );
    return Response.json({ ok: true, movements });
  } catch (err) {
    return errorResponse(err);
  }
}
