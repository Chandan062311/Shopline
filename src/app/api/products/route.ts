import { getAuth, unauthorized } from "@/lib/auth";
import { createProductBlock } from "@/lib/blocks";
import { listProducts } from "@/lib/repo";
import { errorResponse } from "@/lib/sarvam";

export async function GET() {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    return Response.json({ ok: true, products: await listProducts(auth.store.id) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json()) as Record<string, unknown>;
    const product = await createProductBlock(auth.store.id, {
      name: typeof body.name === "string" ? body.name : undefined,
      aliases: Array.isArray(body.aliases) ? (body.aliases as string[]) : undefined,
      unit: typeof body.unit === "string" ? body.unit : undefined,
      price: Number(body.price) || 0,
      stock: Number(body.stock) || 0,
      lowStockAt: typeof body.lowStockAt === "number" ? body.lowStockAt : undefined,
      category: typeof body.category === "string" ? body.category : undefined,
      expiry: typeof body.expiry === "string" ? body.expiry : undefined,
      barcode: typeof body.barcode === "string" ? body.barcode : undefined,
    });
    return Response.json({ ok: true, product });
  } catch (err) {
    return errorResponse(err);
  }
}
