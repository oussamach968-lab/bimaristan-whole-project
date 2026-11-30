import type { Metadata } from "next";

import { AuthShowcase } from "@/components/auth/auth-showcase";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "Forgot password — Bimaristan" };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <AuthShowcase />
      <div className="flex items-start justify-center bg-surface dark:bg-background">
        <div className="w-full">
          <ForgotPasswordForm expired={error === "expired"} />
        </div>
      </div>
    </main>
  );
}
