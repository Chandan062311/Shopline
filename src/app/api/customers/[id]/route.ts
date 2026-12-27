import { getAuth, unauthorized } from "@/lib/auth";
import { getCustomerDetail, updateCustomer } from "@/lib/repo";
import { SarvamError, errorResponse } from "@/lib/sarvam";

export const maxDuration = 30;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const { id } = await params;
    const detail = await getCustomerDetail(auth.store.id, id);
    if (!detail) throw new SarvamError("Customer not found.", 404, "customer_not_found");
    return Response.json({ ok: true, detail });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const { id } = await params;
    const body = (await request.json()) as {
      name?: string;
      notes?: string | null;
      tags?: string[];
      marketingOptIn?: boolean;
    };
    const customer = await updateCustomer(auth.store.id, id, {
      name: typeof body.name === "string" ? body.name : undefined,
      notes: body.notes === undefined ? undefined : body.notes ? String(body.notes) : null,
      tags: Array.isArray(body.tags) ? body.tags.map(String) : undefined,
      marketingOptIn:
        typeof body.marketingOptIn === "boolean" ? body.marketingOptIn : undefined,
    });
    if (!customer) throw new SarvamError("Customer not found.", 404, "customer_not_found");
    return Response.json({ ok: true, customer });
  } catch (err) {
    return errorResponse(err);
  }
}
