"use server";

import { headers } from "next/headers";

import { createClient } from "@/lib/supabase/server";

export type ForgotResult = { ok: true } | { ok: false; error: string } | undefined;

async function siteUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = host.startsWith("localhost") ? "http" : "https";
  return `${proto}://${host}`;
}

/**
 * Send a password-reset email. The answer is the same whether or not the email
 * has an account, so this form can't be used to find out who is registered.
 */
export async function requestPasswordReset(_prev: ForgotResult, formData: FormData): Promise<ForgotResult> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteUrl()}/auth/reset`,
  });

  if (error) {
    const msg = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
    if (msg.includes("rate") || error.status === 429) {
      return { ok: false, error: "Too many requests. Please wait a few minutes and try again." };
    }
    // Anything else (unknown email, etc.) looks the same as success to the visitor.
    console.error("resetPasswordForEmail:", error.message);
  }
  return { ok: true };
}
