import type { Metadata } from "next";

import { AuthShowcase } from "@/components/auth/auth-showcase";
import { AuthPanel } from "@/components/auth/auth-panel";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = {
  title: "Sign in — Bimaristan",
};

const ERROR_MESSAGES: Record<string, string> = {
  devices: "You're already signed in on 2 devices. Log out on another device, or contact support to free a slot.",
  oauth: "Google sign-in didn't complete. Please try again.",
};

/** Figma frame 31:531 — "Login" (split 720/720 layout) */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; reset?: string }>;
}) {
  const { error, reset } = await searchParams;
  const message = error ? ERROR_MESSAGES[error] : null;

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <AuthShowcase />
      <div className="flex items-start justify-center bg-surface dark:bg-background">
        <div className="w-full">
          {reset === "ok" && (
            <div role="status" className="mx-auto mt-6 max-w-md rounded-lg bg-emerald-50 px-4 py-3 text-center text-sm font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
              <T>Password updated. Sign in with your new password.</T>
            </div>
          )}
          {message && (
            <div className="mx-auto mt-6 max-w-md rounded-lg bg-destructive/10 px-4 py-3 text-center text-sm font-medium text-destructive">
              <T>{message}</T>
            </div>
          )}
          <AuthPanel />
        </div>
      </div>
    </main>
  );
}
