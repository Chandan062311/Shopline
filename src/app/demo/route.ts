import { NextResponse } from "next/server";
import { createSession, SESSION_COOKIE } from "@/lib/auth";
import { ensureDemoStore } from "@/lib/repo";

export const maxDuration = 30;

export async function GET(request: Request) {
  try {
    const { user, store } = await ensureDemoStore();
    const token = await createSession(user.id, store.id);
    const res = NextResponse.redirect(new URL("/store", request.url), 303);
    res.headers.set("Cache-Control", "no-store");
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    console.error("[demo] failed", err);
    return NextResponse.redirect(new URL("/login", request.url), 303);
  }
}
