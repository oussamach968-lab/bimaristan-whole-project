import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Hourglass, XCircle } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { COURSE_PLAN_LABEL, METHOD_LABEL, PAYMENT_COLUMNS, UUID_RE, adminDb, expireOverdue, formatDZ, prettyRip, type PaymentRow } from "@/lib/manual-payments";
import { Countdown, CopyButton, ProofForm } from "./proof-form";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Payment — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  await expireOverdue(user.id);

  const db = adminDb();
  const { data } = await db.from("manual_payments").select(PAYMENT_COLUMNS).eq("id", id).maybeSingle();
  const p = data as PaymentRow | null;
  if (!p || p.student_id !== user.id) notFound();

  let courseSlug: string | null = null;
  if (p.kind === "course" && p.course_id) {
    const { data: c } = await db.from("courses").select("slug").eq("id", p.course_id).maybeSingle();
    courseSlug = (c as { slug: string | null } | null)?.slug ?? null;
  }
  let bookSlug: string | null = null;
  if (p.kind === "book" && p.book_id) {
    const { data: b } = await db.from("books").select("slug").eq("id", p.book_id).maybeSingle();
    bookSlug = (b as { slug: string } | null)?.slug ?? null;
  }
  let packSlug: string | null = null;
  if (p.book_pack_id) {
    const { data: bp } = await db.from("book_packs").select("slug").eq("id", p.book_pack_id).maybeSingle();
    packSlug = (bp as { slug: string } | null)?.slug ?? null;
  }
  const retryHref = packSlug ? `/dashboard/ebook-packs/${packSlug}` :
    p.kind === "course" ? (courseSlug ? `/dashboard/courses/${courseSlug}` : "/dashboard/explore") : p.kind === "book" ? (bookSlug ? `/dashboard/books/${bookSlug}` : "/dashboard/explore?view=ebooks") : "/dashboard/subscribe";
  const isRip = p.method === "baridimob";
  const account = isRip ? prettyRip(p.payee_account) : p.payee_account;
  const copyValue = isRip ? p.payee_account.replace(/\D/g, "") : p.payee_account.replace(/\s*\(key.*$/, "");

  return (
    <DashboardShell title="Payment" subtitle={`${METHOD_LABEL[p.method]} · ${p.title}`}>
      <div className="mx-auto max-w-xl" data-testid="payment-page" data-status={p.status}>
        <div className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
          <p className="text-sm text-qcm-muted dark:text-muted-foreground"><T>{p.title}</T></p>
          <p className="mt-1 text-3xl font-bold text-foreground" data-testid="payment-amount"><T>{formatDZ(p.amount)}</T></p>
          {(p.kind === "course" || p.kind === "book") && p.course_plan && (
            <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground"><T>{COURSE_PLAN_LABEL[p.course_plan]}</T> <T>access</T></p>
          )}
        </div>

        {p.status === "awaiting_proof" && (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              <span className="font-medium"><T>Send your proof before the time runs out</T></span>
              <Countdown expiresAt={p.expires_at} />
            </div>

            <section className="mt-4 rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
              <h2 className="text-base font-semibold text-foreground"><T>1. Send the money with </T><T>{METHOD_LABEL[p.method]}</T></h2>
              <p className="mt-1 text-sm text-qcm-muted dark:text-muted-foreground">
                <T>Send exactly </T><strong className="text-foreground"><T>{formatDZ(p.amount)}</T></strong> <T>to this account:</T>
              </p>
              <dl className="mt-3 space-y-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-qcm-muted dark:text-muted-foreground"><T>Account holder</T></dt>
                  <dd className="mt-0.5 font-semibold text-foreground" data-testid="payee-holder"><T>{p.payee_holder}</T></dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-qcm-muted dark:text-muted-foreground">{isRip ? <T>{"BaridiMob RIP"}</T> : <T>{"CCP number and key"}</T>}</dt>
                  <dd className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="break-all font-mono text-base font-semibold text-foreground" data-testid="payee-account"><T>{account}</T></span>
                    <CopyButton value={copyValue} label={isRip ? "RIP" : "CCP number"} />
                  </dd>
                </div>
              </dl>
            </section>

            <section className="mt-4 rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
              <h2 className="text-base font-semibold text-foreground"><T>2. Send us the proof</T></h2>
              <p className="mb-3 mt-1 text-sm text-qcm-muted dark:text-muted-foreground">
                <T>Add a photo or screenshot of the receipt, then press Submit. The person who receives the money checks it and
                activates your access.</T>
              </p>
              <ProofForm paymentId={p.id} />
            </section>
          </>
        )}

        {p.status === "submitted" && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-500/10" data-testid="status-submitted">
            <p className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200"><Hourglass className="size-5" aria-hidden /> <T>Waiting for review</T></p>
            <p className="mt-2 text-sm text-amber-900/90 dark:text-amber-200/90">
              <T>We received your proof. As soon as it is checked your access is activated and you get a notification here.</T>
            </p>
          </div>
        )}

        {p.status === "approved" && (
          <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-5 dark:border-emerald-500/30 dark:bg-emerald-500/10" data-testid="status-approved">
            <p className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-200"><CheckCircle2 className="size-5" aria-hidden /> <T>Payment confirmed</T></p>
            <p className="mt-2 text-sm text-emerald-900/90 dark:text-emerald-200/90"><T>Your access is active.</T></p>
            <Link
              href={p.kind === "course" && courseSlug ? `/dashboard/courses/${courseSlug}/learn` : p.kind === "book" ? (bookSlug && !p.book_pack_id ? `/dashboard/books/${bookSlug}` : "/dashboard/books") : "/dashboard/qcm"}
              className="mt-3 inline-flex rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90"
            >
              {p.kind === "course" ? <T>{"Go to the course"}</T> : p.kind === "book" ? (p.book_pack_id ? <T>{"Open my bookshelf"}</T> : <T>{"Open the book"}</T>) : <T>{"Start the QCM"}</T>}
            </Link>
          </div>
        )}

        {p.status === "rejected" && (
          <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-5 dark:border-red-500/30 dark:bg-red-500/10" data-testid="status-rejected">
            <p className="flex items-center gap-2 font-semibold text-red-800 dark:text-red-200"><XCircle className="size-5" aria-hidden /> <T>Payment not accepted</T></p>
            {p.reject_reason && <p className="mt-2 text-sm text-red-800 dark:text-red-200"><T>Reason: </T><T>{p.reject_reason}</T></p>}
            <Link href={retryHref} className="mt-3 inline-flex rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90"><T>Try again</T></Link>
          </div>
        )}

        {(p.status === "expired" || p.status === "cancelled") && (
          <div className="mt-4 rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid={`status-${p.status}`}>
            <p className="font-semibold text-foreground">{p.status === "expired" ? <T>{"Time is up for this payment"}</T> : <T>{"Payment cancelled"}</T>}</p>
            <p className="mt-1 text-sm text-qcm-muted dark:text-muted-foreground">
              {p.status === "expired"
                ? <T>{"The time to send the proof ran out. If you already sent the money, contact support with your receipt."}</T>
                : <T>{"Nothing was charged."}</T>}
            </p>
            <Link href={retryHref} className="mt-3 inline-flex rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90"><T>Start again</T></Link>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-qcm-muted dark:text-muted-foreground">
          <Link href="/dashboard/payments" className="underline"><T>All my payments</T></Link>
        </p>
      </div>
    </DashboardShell>
  );
}
