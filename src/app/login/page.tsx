import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";

export const instant = false;

export const metadata: Metadata = {
  title: "Start your shop — Shopline",
  description:
    "Create your kirana shop account on Shopline: get your own customer line, voice-ordering dashboard, khata, stock and WhatsApp ordering.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const params = await searchParams;
  const initialMode = params.mode === "signin" ? "signin" : "signup";
  return <LoginForm initialMode={initialMode} />;
}
