import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";

import { AcademicWizard } from "@/components/academic/academic-wizard";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { landingPathForRole, requireUser } from "@/lib/supabase/auth";
import { getAcademicStatus, getActiveCatalog } from "@/lib/academic-loader";
import { signOut } from "@/app/login/actions";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = {
  title: "Your studies — Bimaristan",
};

/**
 * Mandatory academic-profile step for student accounts. Lives outside
 * /dashboard on purpose, so the dashboard's profile check can send students
 * here without redirecting in a loop.
 */
export default async function OnboardingPage() {
  const me = await requireUser();

  // Staff accounts never go through student onboarding.
  if (me.role !== "student") redirect(landingPathForRole(me.role));

  // Already done (or status unreadable => fail open): go to the dashboard.
  const status = await getAcademicStatus(me.id);
  if (status.state !== "incomplete") redirect("/dashboard");

  const catalog = await getActiveCatalog();
  const firstName = me.full_name?.trim().split(" ")[0];

  return (
    <main className="min-h-dvh bg-surface dark:bg-background">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-5 py-6">
        <span className="text-2xl font-extrabold text-ink dark:text-foreground"><T>Bimaristan</T></span>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <form action={signOut}>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-qcm-muted hover:bg-qcm-tintbg hover:text-foreground dark:text-foreground/70 dark:hover:bg-white/10"
            >
              <LogOut className="size-4" aria-hidden /> <T>Log out</T>
            </button>
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-5 pb-16">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">
            {firstName ? `Welcome, ${firstName}` : <T>{"Welcome"}</T>}
          </h1>
          <p className="mt-2 text-qcm-muted dark:text-foreground/70">
            <T>Tell us about your studies. It takes under a minute and sets up
            Bimaristan for your university and year.</T>
          </p>
        </div>

        <div className="rounded-2xl border border-qcm-line bg-card p-5 sm:p-8 dark:border-white/10">
          <AcademicWizard catalog={catalog} mode="onboarding" />
        </div>
      </div>
    </main>
  );
}
