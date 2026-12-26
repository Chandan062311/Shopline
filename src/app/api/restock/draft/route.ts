import { draftRestockOrder } from "@/lib/assistant";
import { getAuth, unauthorized } from "@/lib/auth";
import { getStoreSnapshot } from "@/lib/repo";
import { errorResponse, SarvamError } from "@/lib/sarvam";
import { isSupportedLang } from "@/lib/language";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json()) as {
      supplierName?: string;
      supplierLang?: string;
      items?: { name: string; unit: string; stock: number; lowStockAt: number }[];
    };

    const snapshot = await getStoreSnapshot(auth.store);
    const lowStock = snapshot.products
      .filter((p) => p.stock <= p.lowStockAt)
      .map((p) => ({ name: p.name, unit: p.unit, stock: p.stock, lowStockAt: p.lowStockAt }));
    const items =
      Array.isArray(body.items) && body.items.length > 0
        ? body.items
            .filter((i) => typeof i?.name === "string")
            .slice(0, 40)
        : lowStock.slice(0, 40);
    if (items.length === 0) {
      throw new SarvamError("No low-stock items found.", 400, "missing_items");
    }
    if (!isSupportedLang(body.supplierLang)) {
      throw new SarvamError("Missing supplier language.", 400, "missing_supplier_lang");
    }

    const result = await draftRestockOrder({
      items,
      supplierName: body.supplierName,
      ownerLang: auth.store.ownerLang,
      supplierLang: body.supplierLang,
      storeName: auth.store.name || "Kirana Store",
    });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
