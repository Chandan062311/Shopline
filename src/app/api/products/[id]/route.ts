import { getAuth, unauthorized } from "@/lib/auth";
import { updateProductFields } from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const { id } = await params;
    const body = (await request.json()) as {
      stockDelta?: number;
      stock?: number;
      price?: number;
      category?: string;
      expiry?: string | null;
    };
    const patch: Parameters<typeof updateProductFields>[2] = {};
    if (body.stockDelta !== undefined) {
      const delta = Number(body.stockDelta);
      if (!Number.isFinite(delta)) throw new SarvamError("Invalid stock change.", 400, "invalid_stock");
      patch.stockDelta = delta;
    }
    if (body.stock !== undefined) {
      const stock = Number(body.stock);
      if (!Number.isFinite(stock) || stock < 0) {
        throw new SarvamError("Invalid stock value.", 400, "invalid_stock");
      }
      patch.stock = stock;
    }
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0) {
        throw new SarvamError("Invalid price.", 400, "invalid_price");
      }
      patch.price = price;
    }
    if (typeof body.category === "string") patch.category = body.category.slice(0, 60);
    if (body.expiry !== undefined) {
      if (body.expiry === null || body.expiry === "") patch.expiry = null;
      else if (/^\d{4}-\d{2}-\d{2}$/.test(body.expiry)) patch.expiry = body.expiry;
      else throw new SarvamError("Invalid expiry date.", 400, "invalid_expiry");
    }
    const product = await updateProductFields(auth.store.id, id, patch);
    if (!product) throw new SarvamError("Product not found.", 404, "product_not_found");
    return Response.json({ ok: true, product });
  } catch (err) {
    return errorResponse(err);
  }
}
