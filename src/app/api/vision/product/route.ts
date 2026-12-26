import { clientIp, getAuth, unauthorized } from "@/lib/auth";
import { normalizeUnit } from "@/lib/catalog";
import { checkRateLimit } from "@/lib/repo";
import { errorResponse, SarvamError, visionReadProduct } from "@/lib/sarvam";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const limit = await checkRateLimit(`vision:${auth.store.id}:${clientIp(request)}`, 10, 60);
    if (!limit.allowed) throw new SarvamError("Too many scans. Try again in a minute.", 429, "rate_limited");

    const form = await request.formData();
    const file = form.get("image");
    if (!(file instanceof File)) {
      throw new SarvamError("Please upload a product photo.", 400, "missing_image");
    }
    const result = await visionReadProduct(file);
    const unit = normalizeUnit(result.unit) ?? "pcs";
    const price = typeof result.price === "number" && Number.isFinite(result.price) && result.price > 0 ? result.price : 0;
    return Response.json({
      ok: true,
      item: {
        name: result.name.trim().slice(0, 120),
        unit,
        price,
        stock: 6,
        category: (result.category || "Scanned").trim().slice(0, 60),
        aliases: Array.isArray(result.aliases)
          ? result.aliases.map((a) => String(a).trim()).filter(Boolean).slice(0, 6)
          : [],
        brand: result.brand || undefined,
        priceVisible: price > 0,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
