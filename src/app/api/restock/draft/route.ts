import { draftRestockOrder, type RestockInput } from "@/lib/assistant";
import { errorResponse, SarvamError } from "@/lib/sarvam";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<RestockInput>;
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new SarvamError("No low-stock items provided.", 400, "missing_items");
    }
    if (!body.ownerLang || !body.supplierLang || !body.storeName) {
      throw new SarvamError("Missing language or store name.", 400, "missing_fields");
    }

    const result = await draftRestockOrder({
      items: body.items.slice(0, 40),
      supplierName: body.supplierName,
      ownerLang: body.ownerLang,
      supplierLang: body.supplierLang,
      storeName: body.storeName,
    });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
