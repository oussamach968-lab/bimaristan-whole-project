import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { NewSessionWizard } from "@/components/dashboard/qcm/new-session-wizard";
import { requireUser } from "@/lib/supabase/auth";
import { getExamYears, getWizardHierarchy } from "@/lib/qcm-wizard-loader";
import { getActiveSubscriptionScope } from "@/lib/subscription-loader";
import { ResumeSessionCard } from "@/components/dashboard/qcm/revision-resume-cards";
import { getDraft } from "@/lib/qcm-revision";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = {
  title: "New QCM Session — Bimaristan",
};

/** New Session wizard, locked to the student's subscribed faculty + year.
 *  Content outside their subscription is never loaded. */
export default async function NewSessionPage() {
  const user = await requireUser();

  // Staff who manage QCM content (super admin / admin / mod) get full access to
  // the whole bank without a subscription.
  const staffAccess =
    user.role === "super_admin" || user.role === "admin" || user.role === "mod";
  if (staffAccess) {
    const [units, examYears] = await Promise.all([getWizardHierarchy(), getExamYears()]);
    return (
      <DashboardShell title="QCM" subtitle="New Session">
        <NewSessionWizard units={units} examYears={examYears} />
      </DashboardShell>
    );
  }

  // Determine the faculty + year their active subscription unlocks.
  const scope = await getActiveSubscriptionScope(user.id);

  if (!scope) {
    return (
      <DashboardShell title="QCM" subtitle="New Session">
        <div className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-card p-8 text-center dark:border-white/10">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-qcm-blue/10 text-qcm-blue">
            <Lock className="size-7" aria-hidden />
          </div>
          <h2 className="mt-5 text-xl font-semibold text-foreground">
            <T>Subscribe to start QCM sessions</T>
          </h2>
          <p className="mt-2 text-qcm-muted dark:text-foreground/70">
            <T>Practising with the question bank requires an active subscription.</T>
          </p>
          <Link
            href="/dashboard/subscribe"
            className="mt-6 inline-block rounded-lg bg-qcm-blue px-6 py-3 text-sm font-medium text-white hover:bg-qcm-blue/90"
          >
            <T>View subscription plans</T>
          </Link>
        </div>
      </DashboardShell>
    );
  }

  // Only load content for their subscribed faculty + year.
  const [units, examYears, draft] = await Promise.all([getWizardHierarchy(scope.yearId), getExamYears(scope.yearId), getDraft(user.id)]);

  return (
    <DashboardShell title="QCM" subtitle="New Session">
      {draft && (
        <div className="-mt-7 mb-6">
          <ResumeSessionCard title={draft.title} answered={draft.answered} total={draft.total} updatedAt={draft.updatedAt} />
        </div>
      )}
      <NewSessionWizard units={units} examYears={examYears} />
    </DashboardShell>
  );
}
