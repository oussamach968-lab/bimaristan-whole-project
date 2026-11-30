import type { Metadata } from "next";
import Link from "next/link";
import { Users, ListChecks, CreditCard, BookCheck, ClipboardCheck, BookOpen, Layers, Wallet, MonitorSmartphone, GraduationCap, Trophy, Timer, UserSearch, BarChart3, MessageSquareWarning, Gauge, HandCoins, MapPinned, Receipt, Presentation, Tag, BookOpenText, Calculator, Megaphone, Briefcase, HardDrive, Heart, Library, Newspaper } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { openFlagCount } from "./flags/actions";
import { countWaiting } from "@/lib/manual-payments-review";
import { adminDb } from "@/lib/manual-payments";
import { countPendingQuestions, reviewScopeFor } from "@/lib/qcm-review-loader";

export const metadata: Metadata = {
  title: "Admin — Bimaristan",
};

export default async function AdminHomePage() {
  const me = await requireRole(["super_admin", "admin"]);
  const isSuper = me.role === "super_admin";
  const firstName = me.full_name?.trim().split(" ")[0] || "Admin";
  const openFlags = await openFlagCount();
  const waitingPayments = await countWaiting(me);
  const waitingQuestions = await countPendingQuestions(await reviewScopeFor(me));
  const { data: pendingBooksRows } = await adminDb().from("books").select("id").eq("status", "pending_review");
  const pendingBooks = ((pendingBooksRows ?? []) as unknown[]).length;

  return (
    <DashboardShell title="Admin">
      <h2 className="text-2xl font-semibold text-foreground">
        Welcome, {firstName}
      </h2>
      <p className="mt-1 text-qcm-muted dark:text-foreground/70">
        Manage your team, content, and platform.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link
          href="/dashboard/payments/review"
          data-testid="card-payments"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="relative flex size-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
            <HandCoins className="size-6" aria-hidden />
            {waitingPayments > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-5 text-white" data-testid="payments-badge">{waitingPayments}</span>
            )}
          </span>
          <div>
            <p className="font-semibold text-foreground">Payments to review</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              {waitingPayments > 0 ? `${waitingPayments} waiting for your check` : "BaridiMob / CCP proofs"}
            </p>
          </div>
        </Link>

        {me.role === "super_admin" && (
          <Link
            href="/dashboard/admin/transactions"
            data-testid="card-transactions"
            className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
          >
            <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
              <Receipt className="size-6" aria-hidden />
            </span>
            <div>
              <p className="font-semibold text-foreground">All payments</p>
              <p className="text-sm text-qcm-muted dark:text-foreground/60">
                Every confirmed purchase, with who accepted it
              </p>
            </div>
          </Link>
        )}

        {isSuper && (
          <Link
            href="/dashboard/admin/storage"
            data-testid="card-storage"
            className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
          >
            <span className="flex size-12 items-center justify-center rounded-xl bg-red-500/10 text-red-600">
              <HardDrive className="size-6" aria-hidden />
            </span>
            <div>
              <p className="font-semibold text-foreground">Storage</p>
              <p className="text-sm text-qcm-muted dark:text-foreground/60">Delete old saved PDF copies to free Supabase space</p>
            </div>
          </Link>
        )}

        <Link
          href="/dashboard/admin/ebook-packs"
          data-testid="card-ebook-packs"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-amber-700/10 text-amber-800">
            <Library className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Ebook packs</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">Sell several ebooks together at one price</p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/changelog"
          data-testid="card-changelog"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700">
            <Newspaper className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">What's new</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">Write updates for the public changelog</p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/ambassadors"
          data-testid="card-ambassadors"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600">
            <Heart className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Ambassadors</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">Links, codes, prepaid subscriptions and what you owe them</p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/b2b"
          data-testid="card-b2b"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600">
            <Briefcase className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Business requests</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">Instructors, ebooks, ads and academies from the “For businesses” page</p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/ads"
          data-testid="card-ads"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-orange-500/10 text-orange-600">
            <Megaphone className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Ads</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">Advertisers&apos; banners, with views and clicks</p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/exam-calculators"
          data-testid="card-exam-calculators"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600">
            <Calculator className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Exam calculators</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">Paste an exam&apos;s correction, students calculate their mark</p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/books"
          data-testid="card-books"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-amber-700/10 text-amber-800">
            <BookOpenText className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Ebooks{pendingBooks > 0 ? ` (${pendingBooks} to review)` : ""}</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">Review and publish the books instructors send</p>
          </div>
        </Link>

        {me.role === "super_admin" && (
          <Link
            href="/dashboard/admin/promo-codes"
            data-testid="card-promo-codes"
            className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
          >
            <span className="flex size-12 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600">
              <Tag className="size-6" aria-hidden />
            </span>
            <div>
              <p className="font-semibold text-foreground">Promo codes</p>
              <p className="text-sm text-qcm-muted dark:text-foreground/60">
                Discounts for courses, packs and subscriptions
              </p>
            </div>
          </Link>
        )}

        {me.role === "super_admin" && (
          <Link
            href="/dashboard/admin/instructors"
            data-testid="card-instructors"
            className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
          >
            <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
              <Presentation className="size-6" aria-hidden />
            </span>
            <div>
              <p className="font-semibold text-foreground">Instructors</p>
              <p className="text-sm text-qcm-muted dark:text-foreground/60">
                Profiles, courses and earnings by payment way
              </p>
            </div>
          </Link>
        )}

        {me.role === "super_admin" && (
          <Link
            href="/dashboard/admin/faculty-admins"
            data-testid="card-faculty-admins"
            className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
          >
            <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-teal/10 text-qcm-teal">
              <MapPinned className="size-6" aria-hidden />
            </span>
            <div>
              <p className="font-semibold text-foreground">Faculty responsibles</p>
              <p className="text-sm text-qcm-muted dark:text-foreground/60">
                Who handles each faculty
              </p>
            </div>
          </Link>
        )}

        <Link
          href="/dashboard/admin/users"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <Users className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Team Management</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Create mods & instructors
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/qcm"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-teal/10 text-qcm-teal">
            <ListChecks className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">QCM Content</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Add units, lessons & questions
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/plans"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <CreditCard className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Subscription Plans</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Set prices per faculty & year
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/course-review"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-teal/10 text-qcm-teal">
            <BookCheck className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Course Review</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Approve or reject submissions
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/qcm-review"
          data-testid="card-qcm-review"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="relative flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <ClipboardCheck className="size-6" aria-hidden />
            {waitingQuestions > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-5 text-white" data-testid="questions-badge">{waitingQuestions}</span>
            )}
          </span>
          <div>
            <p className="font-semibold text-foreground">Question Review</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              {me.role === "super_admin" ? "Approve moderator questions" : "Questions of your faculties"}
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/courses"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <BookOpen className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">All Courses</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Manage or delete any course
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/packs"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <Layers className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Course Packs</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Bundle courses & sell together
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/cards"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <Wallet className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Top-up Cards</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Create & track redemption codes
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/devices"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <MonitorSmartphone className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Devices</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Free a slot when a student switches
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/book-tokens"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <BookOpen className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Book Tokens</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Generate QR codes for physical books
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/academics"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-teal/10 text-qcm-teal">
            <GraduationCap className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Academic Catalog</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Universities, programs & academic years
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/exams"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <Timer className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Exam Blancs</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Timed exams, results & retakes
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/leaderboard"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <Trophy className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Leaderboard</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Rankings, academic years & winners
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/flags"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
          data-testid="admin-flags-card"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
            <MessageSquareWarning className="size-6" aria-hidden />
          </span>
          <div>
            <p className="flex items-center gap-2 font-semibold text-foreground">
              Question reports
              {openFlags > 0 ? (
                <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white" data-testid="admin-flags-badge">
                  {openFlags}
                </span>
              ) : null}
            </p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              {openFlags > 0 ? `${openFlags} question${openFlags === 1 ? "" : "s"} flagged by students` : "Students flag wrong questions here"}
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/question-difficulty"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
          data-testid="admin-difficulty-card"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-danger/10 text-qcm-danger">
            <Gauge className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Hard questions</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              See which questions students miss most
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/students"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-teal/10 text-qcm-teal">
            <UserSearch className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Students</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Find a student, edit plans, wallet
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/admin/revenue"
          className="flex items-center gap-4 rounded-xl border border-qcm-line bg-card p-6 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
            <BarChart3 className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-foreground">Revenue</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Per university, wallet vs card, CSV
            </p>
          </div>
        </Link>
      </div>
    </DashboardShell>
  );
}
