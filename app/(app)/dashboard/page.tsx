import { Suspense } from "react";
import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { StatCard } from "@/components/dashboard/stat-card";
import { ContinueLearning } from "@/components/dashboard/continue-learning";
import { QcmPerformance } from "@/components/dashboard/qcm-performance";
import { RecentActivities } from "@/components/dashboard/recent-activities";
import { QcmQuickStart } from "@/components/dashboard/qcm/qcm-quick-start";
import { QcmAnalyticsSection } from "@/components/dashboard/analytics/qcm-analytics-section";
import { AnalyticsSkeleton } from "@/components/dashboard/analytics/analytics-skeleton";
import { RevisionDueCard } from "@/components/dashboard/revision-due-card";
import { ResumeSessionCard, SmartRevisionCard } from "@/components/dashboard/qcm/revision-resume-cards";
import { OfflineQcmCard } from "@/components/qcm-offline/offline-card";
import { DashboardAds } from "@/components/ads/dashboard-ads";
import { getDraft, getRevisionQueue } from "@/lib/qcm-revision";
import { requireUser } from "@/lib/supabase/auth";
import {
  getDashboardData,
  studyYearLabel,
} from "@/lib/dashboard-loader";
import { getContinueLearning } from "@/lib/courses-loader";
import { getDueCount } from "@/lib/flashcard-decks-loader";
import { canUseFlashcards } from "@/lib/flashcard-access";
import {
  getWeeklyPerformance,
  getRecentActivities,
} from "@/lib/dashboard-widgets-loader";
import type { Stat } from "@/lib/dashboard-data";

import { T } from "@/components/i18n/lang-provider";
import Link from "next/link";
import { Heart, Sparkles } from "lucide-react";
import { pointsSummary } from "@/lib/study-points";
import { ambassadorOf } from "@/lib/ambassadors";
export const metadata: Metadata = {
  title: "Dashboard — Bimaristan",
};

/** Figma frame 39:14 — "Students dashboard" (now reading real data) */
export default async function DashboardPage() {
  const user = await requireUser();
  const amb = await ambassadorOf(user.id).catch(() => null);
  const points = user.role === "student" ? await pointsSummary().catch(() => null) : null;
  // All of these only need the user, so they run at the same time.
  const [d, continueCourse, weekly, activities, dueCards, draft, revision] = await Promise.all([
    getDashboardData(user),
    getContinueLearning(user.id),
    getWeeklyPerformance(user.id),
    getRecentActivities(user.id),
    // The revision box only appears for students who can use flashcards (active QCM subscription).
    canUseFlashcards(user).then((ok) => (ok ? getDueCount() : 0)),
    getDraft(user.id),
    getRevisionQueue(1),
  ]);

  const firstName =
    user.full_name?.trim().split(" ")[0] || "there";

  const stats: Stat[] = [
    {
      id: "completed",
      label: "Courses enrolled",
      value: String(d.coursesEnrolled),
      note: d.coursesCompleted
        ? `${d.coursesCompleted} active`
        : "Start a course",
      noteTone: "positive",
      icon: "course",
    },
    {
      id: "qcm",
      label: "QcM solved",
      value: String(d.qcmSolved),
      unit: "Questions",
      note: d.qcmAvgScore != null ? `${d.qcmAvgScore}% Average` : "No attempts yet",
      noteTone: "positive",
      icon: "qcm",
    },
    {
      id: "wallet",
      label: "Wallet Balance",
      value: d.walletBalance.toLocaleString(),
      unit: d.walletCurrency,
      note: "TopUP your account",
      noteTone: "primary",
      icon: "wallet",
    },
  ];

  return (
    <DashboardShell title="Dashboard">
      {/* Greeting + status chips */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-ink dark:text-foreground sm:text-price">
            <T>Welcome back, </T><T>{firstName}</T>!
          </h2>
          <p className="mt-2 text-lg font-light text-ink dark:text-foreground sm:text-xl">
            {d.qcmSolved > 0
              ? `You've solved ${d.qcmSolved} questions so far. Keep it up!`
              : <T>{"Ready to start studying? Let's go!"}</T>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <span className="inline-flex h-[22px] items-center rounded-pill bg-primary px-3 text-xs font-medium text-white">
            <T>{studyYearLabel(d.studyYear)}</T>
          </span>
          {d.hasActiveSubscription && (
            <span className="inline-flex h-[22px] items-center rounded-pill bg-primary/25 px-3 text-xs font-medium text-primary">
              <T>Active subscription</T>
            </span>
          )}
        </div>
      </div>

      {/* ambassadors: shortcut to their space */}
      {amb && (
        <Link href="/dashboard/ambassador" className="mt-6 flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800 hover:border-rose-400 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200" data-testid="amb-dash-card">
          <Heart className="size-5" aria-hidden /> <T>Your ambassador space: link, code and earnings</T> →
        </Link>
      )}

      {/* study points: shortcut to the discount page */}
      {points && (
        <Link href="/dashboard/points" className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 hover:border-amber-400 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100" data-testid="points-dash-card">
          <Sparkles className="size-5 text-amber-600" aria-hidden />
          <span className="font-semibold"><span data-testid="points-dash-balance">{Math.floor(points.balance).toLocaleString("en-US")}</span> <T>study points</T></span>
          <span className="opacity-80">· <T>today</T> {Math.floor(points.today)}/{points.cap}</span>
          <span className="ml-auto font-semibold"><T>Get a discount</T> →</span>
        </Link>
      )}

      {/* Advertisers' banner: turns through every running ad (nothing when there is none) */}
      <DashboardAds className="mt-6" />

      {/* Stat cards */}
      <div className="mt-7 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((stat, i) => (
          <StatCard key={stat.id} stat={stat} index={i} />
        ))}
      </div>

      {/* Flashcards due for review today (hidden when none) */}
      {draft && <ResumeSessionCard title={draft.title} answered={draft.answered} total={draft.total} updatedAt={draft.updatedAt} />}
      <SmartRevisionCard due={revision.due} queue={revision.queue} mastered={revision.mastered} nextDue={revision.nextDue} />
      <OfflineQcmCard />
      <RevisionDueCard due={dueCards} />

      {/* QCM analytics (streams in on its own; never blocks the dashboard) */}
      <div className="mt-9">
        <QcmQuickStart userId={user.id} />
        <div className="mt-8">
          <Suspense fallback={<AnalyticsSkeleton />}>
            <QcmAnalyticsSection />
          </Suspense>
        </div>
      </div>

      {/* Continue learning */}
      <h3 className="mt-9 text-xl font-medium text-ink dark:text-foreground sm:text-body-lg">
        <T>Continue Learning</T>
      </h3>
      <div className="mt-5">
        <ContinueLearning course={continueCourse} />
      </div>

      {/* Performance + activities */}
      <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,737fr)_minmax(0,302fr)]">
        <QcmPerformance data={weekly} />
        <RecentActivities items={activities} />
      </div>
    </DashboardShell>
  );
}
