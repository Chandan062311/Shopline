import { getAuth, unauthorized } from "@/lib/auth";
import { listCustomers } from "@/lib/repo";
import { errorResponse } from "@/lib/sarvam";

export const maxDuration = 30;

export async function GET(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const url = new URL(request.url);
    const customers = await listCustomers(auth.store.id, url.searchParams.get("q") || "");
    return Response.json({ ok: true, customers });
  } catch (err) {
    return errorResponse(err);
  }
}
