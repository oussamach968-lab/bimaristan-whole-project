import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getPendingQuestions, reviewScopeFor } from "@/lib/qcm-review-loader";
import { QuestionReviewCard } from "./review-card";
import { ApproveAllBar } from "./approve-all";

export const metadata: Metadata = { title: "Question Review — Bimaristan Admin" };

export default async function QcmReviewPage() {
  const me = await requireRole(["super_admin", "admin"]);
  const scope = await reviewScopeFor(me);
  const noFaculty = scope !== "all" && scope.length === 0;
  const pending = await getPendingQuestions(scope);

  return (
    <DashboardShell title="Question Review" subtitle="Moderator submissions">
      {noFaculty ? (
        <div data-testid="no-faculty" className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-8 text-center dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="font-medium text-foreground">No faculty assigned to you yet</p>
          <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">
            You review the questions of the faculties you are responsible for. Ask the super admin to assign you one.
          </p>
        </div>
      ) : pending.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-qcm-line p-12 text-center dark:border-white/15">
          <p className="font-medium text-foreground">Nothing to review</p>
          <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">
            Questions submitted by moderators will appear here for approval.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-qcm-muted dark:text-foreground/60">
            {pending.length} question{pending.length === 1 ? "" : "s"} awaiting approval.
          </p>
          {pending.length > 1 && <ApproveAllBar ids={pending.map((q) => q.id)} />}
          {pending.map((q) => (
            <QuestionReviewCard key={q.id} q={q} />
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
