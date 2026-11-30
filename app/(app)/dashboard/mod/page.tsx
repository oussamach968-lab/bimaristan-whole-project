import type { Metadata } from "next";
import Link from "next/link";
import { ListChecks, Clock, CheckCircle2, Flag, Timer } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole, getAppUser } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { staffFaculties } from "@/lib/staff-scope";
import { openFlagCount } from "@/app/(app)/dashboard/admin/flags/actions";

export const metadata: Metadata = { title: "Moderator — Bimaristan" };

export default async function ModDashboardPage() {
  await requireRole(["mod", "super_admin", "admin"]);
  const me = await getAppUser();

  // Count this mod's submitted questions by review state.
  let pendingCount = 0;
  let approvedCount = 0;
  if (me) {
    const admin = createAdminClient();
    const countWhere = async (active: boolean, reviewedNull: boolean) => {
      const q = (admin as unknown as {
        from: (t: string) => {
          select: (c: string, o: { count: "exact"; head: true }) => {
            eq: (k: string, v: unknown) => {
              eq: (k: string, v: unknown) => {
                is: (k: string, v: null) => Promise<{ count: number | null }>;
                not: (k: string, op: string, v: null) => Promise<{ count: number | null }>;
              };
            };
          };
        };
      })
        .from("qcm_questions")
        .select("id", { count: "exact", head: true })
        .eq("created_by", me.id)
        .eq("is_active", active);
      return reviewedNull ? q.is("reviewed_at", null) : q.not("reviewed_at", "is", null);
    };
    const { count: p } = await countWhere(false, true);
    const { count: a } = await countWhere(true, false);
    pendingCount = p ?? 0;
    approvedCount = a ?? 0;
  }

  // faculties this moderator looks after (set by the super admin on "Faculty responsibles")
  const scope = me ? await staffFaculties(me) : [];
  let facultyNames: string[] = [];
  if (Array.isArray(scope) && scope.length) {
    const { data } = await (createAdminClient() as unknown as { from: (t: string) => { select: (c: string) => { in: (k: string, v: string[]) => Promise<{ data: { name: string }[] | null }> } } })
      .from("qcm_faculties").select("name").in("id", scope);
    facultyNames = (data ?? []).map((f) => f.name);
  }
  const hasFaculty = scope === "all" || scope.length > 0;
  const reports = hasFaculty ? await openFlagCount() : 0;

  return (
    <DashboardShell title="Moderator" subtitle="QCM content & submissions">
      <div className="mb-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
          <div className="flex items-center gap-2 text-amber-600">
            <Clock className="size-4" />
            <span className="text-sm">Awaiting approval</span>
          </div>
          <p className="mt-2 text-3xl font-bold text-foreground">{pendingCount}</p>
          <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
            Your questions pending super-admin review
          </p>
        </div>
        <div className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
          <div className="flex items-center gap-2 text-qcm-teal">
            <CheckCircle2 className="size-4" />
            <span className="text-sm">Approved &amp; live</span>
          </div>
          <p className="mt-2 text-3xl font-bold text-foreground">{approvedCount}</p>
          <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
            Your questions now in the bank
          </p>
        </div>
      </div>

      <Link
        href="/dashboard/admin/qcm"
        className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
      >
        <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
          <ListChecks className="size-6" aria-hidden />
        </span>
        <div>
          <p className="font-semibold text-foreground">Manage QCM content</p>
          <p className="text-sm text-qcm-muted dark:text-foreground/60">
            Add units, lessons & questions. New questions are sent to a super admin for approval.
          </p>
        </div>
      </Link>

      <h2 className="mb-1 mt-8 text-lg font-semibold text-foreground">Your faculty</h2>
      {hasFaculty ? (
        <>
          <p className="mb-3 text-sm text-qcm-muted dark:text-foreground/60" data-testid="mod-faculties">
            {scope === "all" ? "All faculties" : facultyNames.join(", ")}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Link href="/dashboard/admin/flags" className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10" data-testid="mod-card-reports">
              <span className="flex size-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
                <Flag className="size-6" aria-hidden />
              </span>
              <div>
                <p className="font-semibold text-foreground">
                  Question reports {reports > 0 && <span className="ml-1 rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white" data-testid="mod-report-count">{reports}</span>}
                </p>
                <p className="text-sm text-qcm-muted dark:text-foreground/60">Fix the questions students reported. Your fix is live right away.</p>
              </div>
            </Link>
            <Link href="/dashboard/admin/exams" className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10" data-testid="mod-card-exams">
              <span className="flex size-12 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600">
                <Timer className="size-6" aria-hidden />
              </span>
              <div>
                <p className="font-semibold text-foreground">Exam blancs</p>
                <p className="text-sm text-qcm-muted dark:text-foreground/60">Create and manage your faculty&apos;s exam blancs.</p>
              </div>
            </Link>
          </div>
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-qcm-line p-5 text-sm text-qcm-muted dark:border-white/15" data-testid="mod-no-faculty">
          You&apos;re not a moderator of a faculty yet. The super admin can add you on the &quot;Faculty responsibles&quot; page; then you&apos;ll fix that faculty&apos;s reported questions and make its exam blancs here.
        </p>
      )}
    </DashboardShell>
  );
}
