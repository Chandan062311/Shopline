import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

export const VISITOR_COOKIE = "shopline_vid";
const ONE_YEAR = 365 * 24 * 60 * 60;

export async function resolveVisitor(): Promise<{ id: string; isNew: boolean }> {
  const jar = await cookies();
  const existing = jar.get(VISITOR_COOKIE)?.value;
  if (existing) return { id: existing, isNew: false };
  return { id: `v_${crypto.randomUUID()}`, isNew: true };
}

export function attachVisitorCookie<T extends NextResponse>(response: T, visitorId: string): T {
  response.cookies.set(VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR,
  });
  return response;
}
