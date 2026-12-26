import { getAuth, unauthorized } from "@/lib/auth";
import { deleteProductBlock, updateProductBlock, type UpdateProductBlockInput } from "@/lib/blocks";
import { errorResponse } from "@/lib/sarvam";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const { id } = await params;
    const body = (await request.json()) as UpdateProductBlockInput;
    const product = await updateProductBlock(auth.store.id, id, body);
    return Response.json({ ok: true, product });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const { id } = await params;
    await deleteProductBlock(auth.store.id, id);
    return Response.json({ ok: true, deleted: id });
  } catch (err) {
    return errorResponse(err);
  }
}
