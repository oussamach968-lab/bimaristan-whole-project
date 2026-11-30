import type { Metadata } from "next";
import Link from "next/link";
import { Plus, BookOpen, TrendingUp } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getAppUser } from "@/lib/supabase/auth";
import {
  getInstructorCourses,
  getInstructorEarnings,
  getInstructorFreeSub,
} from "@/lib/instructor-loader";
import { getSubFaculties, getSubYears } from "@/lib/subscription-loader";
import { FreeSubPicker } from "./free-sub-picker";
import { getAccount, methodsOf } from "@/lib/manual-payments";
import { countWaiting } from "@/lib/manual-payments-review";

export const metadata: Metadata = { title: "Instructor — Bimaristan" };

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-muted-foreground",
  pending_review: "bg-amber-500/15 text-amber-600",
  published: "bg-qcm-teal/15 text-qcm-teal",
  unpublished: "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-muted-foreground",
  archived: "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-muted-foreground",
};

export default async function InstructorPage() {
  await requireRole(["instructor", "super_admin", "admin"]);
  const me = await getAppUser();
  const courses = me ? await getInstructorCourses(me.id) : [];
  const earnings = me ? await getInstructorEarnings(me.id) : null;
  const hasAccount = me ? methodsOf(await getAccount(me.id)).length > 0 : false;
  const waitingPayments = me ? await countWaiting(me) : 0;
  const [faculties, years, freeSub] = me
    ? await Promise.all([
        getSubFaculties(),
        getSubYears(),
        getInstructorFreeSub(me.id),
      ])
    : [[], [], null];

  const facultyName = freeSub
    ? faculties.find((f) => f.id === freeSub.facultyId)?.name ?? null
    : null;
  const yearLabel = freeSub
    ? years.find((y) => y.id === freeSub.yearId)?.label ?? null
    : null;

  return (
    <DashboardShell title="Instructor" subtitle="Courses, earnings & access">
      {/* BaridiMob / CCP payments */}
      <div className="mb-8 flex flex-wrap items-center gap-3 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="instructor-payments">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-semibold text-foreground">BaridiMob / CCP payments</p>
          <p className="text-sm text-qcm-muted dark:text-foreground/60">
            {!hasAccount
              ? "Add your account so students can pay you this way."
              : waitingPayments > 0
                ? `${waitingPayments} payment${waitingPayments === 1 ? "" : "s"} waiting for your check.`
                : "Nothing waiting."}
          </p>
        </div>
        <Link href="/dashboard/payments/review" className="rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white hover:bg-qcm-blue/90">
          Payments{waitingPayments > 0 ? ` (${waitingPayments})` : ""}
        </Link>
        <Link href="/dashboard/payments/account" className={`rounded-lg border px-4 py-2 text-sm font-semibold ${hasAccount ? "border-qcm-line text-foreground dark:border-white/15" : "border-amber-400 bg-amber-50 text-amber-900"}`}>
          {hasAccount ? "My account" : "Add my account"}
        </Link>
        <Link href="/dashboard/instructor/books" data-testid="books-link" className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-semibold text-foreground dark:border-white/15">
          My books
        </Link>
        <Link href="/dashboard/instructor/payouts" data-testid="payouts-link" className="rounded-lg border border-qcm-line px-4 py-2 text-sm font-semibold text-foreground dark:border-white/15">
          My payouts
        </Link>
      </div>

      {/* Earnings summary */}
      {earnings && (
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
            <div className="flex items-center gap-2 text-qcm-muted dark:text-muted-foreground">
              <TrendingUp className="size-4" />
              <span className="text-sm">Estimated earnings</span>
            </div>
            <p className="mt-2 text-3xl font-bold text-foreground">
              {earnings.totalEstimated.toLocaleString()}{" "}
              <span className="text-base font-medium">DZD</span>
            </p>
            <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
              Estimate at current price × sales
            </p>
          </div>
          <div className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
            <span className="text-sm text-qcm-muted dark:text-muted-foreground">Total sales</span>
            <p className="mt-2 text-3xl font-bold text-foreground">{earnings.totalSales}</p>
            <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
              Paid enrollments across courses
            </p>
          </div>
          <div className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
            <span className="text-sm text-qcm-muted dark:text-muted-foreground">Published courses</span>
            <p className="mt-2 text-3xl font-bold text-foreground">
              {courses.filter((c) => c.status === "published").length}
            </p>
            <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
              of {courses.length} total
            </p>
          </div>
        </div>
      )}

      {/* Per-course earnings breakdown */}
      {earnings && earnings.perCourse.some((c) => c.sales > 0) && (
        <div className="mb-8 overflow-hidden rounded-xl border border-qcm-line dark:border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-black/5 text-left dark:bg-white/5">
              <tr>
                <th className="p-3 font-semibold">Course</th>
                <th className="p-3 text-right font-semibold">Price</th>
                <th className="p-3 text-right font-semibold">Sales</th>
                <th className="p-3 text-right font-semibold">Estimated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-qcm-line dark:divide-white/10">
              {earnings.perCourse.filter((c) => c.sales > 0).map((c) => (
                <tr key={c.courseId}>
                  <td className="p-3 text-foreground">{c.title}</td>
                  <td className="p-3 text-right text-foreground">{c.price.toLocaleString()} DZD</td>
                  <td className="p-3 text-right text-foreground">{c.sales}</td>
                  <td className="p-3 text-right font-semibold text-foreground">
                    {c.estimated.toLocaleString()} DZD
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Free QCM subscription */}
      <div className="mb-8">
        <FreeSubPicker
          faculties={faculties}
          years={years}
          current={freeSub}
          facultyName={facultyName}
          yearLabel={yearLabel}
        />
      </div>

      <div className="mb-6 flex items-center justify-between">
        <p className="text-lg font-semibold text-foreground">My Courses</p>
        <Link
          href="/dashboard/instructor/courses/new"
          className="inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-medium text-white hover:bg-qcm-blue/90"
        >
          <Plus className="size-4" /> Create course
        </Link>
      </div>

      {courses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-qcm-line p-12 text-center dark:border-white/15">
          <BookOpen className="mx-auto size-10 text-qcm-muted dark:text-muted-foreground" />
          <p className="mt-4 font-medium text-foreground">No courses yet</p>
          <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">
            Create your first course to get started.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <Link
              key={c.id}
              href={`/dashboard/instructor/courses/${c.id}`}
              className="overflow-hidden rounded-xl border border-qcm-line bg-card transition-colors hover:border-qcm-blue dark:border-white/10"
            >
              <div className="aspect-video bg-qcm-tintbg dark:bg-tint">
                {c.thumbnailUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.thumbnailUrl} alt="" className="size-full object-cover" />
                )}
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[c.status] ?? ""}`}>
                    {c.status.replace("_", " ")}
                  </span>
                  <span className="text-sm font-semibold text-foreground">
                    {c.price ? `${c.price.toLocaleString()} DZD` : "Free"}
                  </span>
                </div>
                <p className="mt-2 font-semibold text-foreground line-clamp-2">{c.title}</p>
                <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
                  {c.sectionCount} sections
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
