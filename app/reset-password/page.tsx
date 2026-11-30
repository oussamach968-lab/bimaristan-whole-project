import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShowcase } from "@/components/auth/auth-showcase";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New password — Bimaristan" };

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/forgot-password?error=expired");

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <AuthShowcase />
      <div className="flex items-start justify-center bg-surface dark:bg-background">
        <div className="w-full">
          <ResetPasswordForm />
        </div>
      </div>
    </main>
  );
}
