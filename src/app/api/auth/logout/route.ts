import { cookies } from "next/headers";
import {
  clearSessionCookie,
  deleteSessionByToken,
  SESSION_COOKIE,
} from "@/lib/auth";
import { errorResponse } from "@/lib/sarvam";

export async function POST() {
  try {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (token) await deleteSessionByToken(token);
    await clearSessionCookie();
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
