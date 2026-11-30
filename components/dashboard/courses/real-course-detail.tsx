"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Check, CheckCircle2, Lock, PlayCircle, ShoppingCart, Send } from "lucide-react";

import { enrollInCourse, payCourseWithWallet } from "@/app/(app)/dashboard/courses/enroll-actions";
import { startManualCoursePayment } from "@/app/(app)/dashboard/payments/actions";
import { previewPromo } from "@/app/(app)/dashboard/promo-actions";
import { PromoCodeField, type AppliedPromo } from "@/components/dashboard/promo/promo-code-field";
import { addToCart } from "@/app/(app)/dashboard/cart/actions";
import { resolveThumb } from "@/lib/video-embed";

import { T, useT } from "@/components/i18n/lang-provider";
import { BuyerCount } from "@/components/shared/buyer-count";
type Lesson = { id: string; title: string; isFreePreview: boolean };
type Section = { id: string; title: string; lessons: Lesson[] };

export function RealCourseDetail({
  course,
  enrolled,
  buyers = 0,
  completedIds = [],
  payment = { slickpay: true, wallet: true, manual: [], openPaymentId: null },
}: {
  course: {
    id: string;
    slug: string | null;
    title: string;
    description: string;
    price: number;
    originalPrice?: number | null;
    discountPercent?: number | null;
    thumbnailUrl: string | null;
    telegramUrl?: string | null;
    examDurationDays?: number | null;
    priceExam?: number | null;
    priceYearly?: number | null;
    priceLifetime?: number | null;
    category: string | null;
    instructorName: string | null;
    sections: Section[];
  };
  enrolled: boolean;
  /** How many students already have this course. */
  buyers?: number;
  /** Lessons the student completed (only for enrolled students). */
  completedIds?: string[];
  /** Ways this course can be paid, chosen by the instructor. */
  payment?: { slickpay: boolean; wallet: boolean; manual: ("baridimob" | "ccp")[]; openPaymentId: string | null };
}) {
  const tUi = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  type SubType = "exam" | "yearly" | "lifetime";
  const [subType, setSubType] = useState<SubType>("yearly");
  const [promo, setPromo] = useState<AppliedPromo | null>(null);
  const freeWithCode = !!promo && promo.final <= 0;

  const lessonCount = course.sections.reduce((n, s) => n + s.lessons.length, 0);
  const isFree = course.price <= 0;
  const doneSet = new Set(enrolled ? completedIds : []);
  const doneCount = course.sections.reduce((n, s) => n + s.lessons.filter((l) => doneSet.has(l.id)).length, 0);
  const percent = lessonCount ? Math.round((100 * doneCount) / lessonCount) : 0;
  const allDone = lessonCount > 0 && doneCount >= lessonCount;

  function enroll() {
    setError(null);
    startTransition(async () => {
      const res = await enrollInCourse(course.id, subType, promo?.code ?? null);
      if (!res.ok) setError(res.error);
      else if ("enrolled" in res) router.push(`/dashboard/courses/${course.slug}/learn`);
      else if ("paymentUrl" in res) window.location.href = res.paymentUrl;
    });
  }

  function payWithWallet() {
    setError(null);
    startTransition(async () => {
      const res = await payCourseWithWallet(course.id, subType, promo?.code ?? null);
      if (!res.ok) setError(res.error);
      else if ("enrolled" in res) router.push(`/dashboard/courses/${course.slug}/learn`);
    });
  }

  const [pickingManual, setPickingManual] = useState(false);
  function payManually(method: "baridimob" | "ccp") {
    setError(null);
    startTransition(async () => {
      const res = await startManualCoursePayment(course.id, subType, method, promo?.code ?? null);
      if (!res.ok) setError(res.error);
      else router.push(`/dashboard/payments/${res.paymentId}`);
    });
  }

  const [addedToCart, setAddedToCart] = useState(false);
  function addToCartHandler() {
    setError(null);
    startTransition(async () => {
      const res = await addToCart(course.id);
      if (!res.ok) setError(res.error);
      else setAddedToCart(true);
    });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* Main */}
      <div>
        <div className="aspect-video overflow-hidden rounded-2xl bg-qcm-tintbg dark:bg-tint">
          {(() => {
            const thumb = resolveThumb(course.thumbnailUrl);
            if (thumb.type === "youtube" || thumb.type === "vimeo" || thumb.type === "bunny") {
              return (
                <iframe
                  src={thumb.embedUrl}
                  title={course.title}
                  className="size-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              );
            }
            if (thumb.type === "image") {
              // eslint-disable-next-line @next/next/no-img-element
              return <img src={thumb.url} alt="" className="size-full object-cover" />;
            }
            return (
              <div className="flex size-full items-center justify-center">
                <BookOpen className="size-12 text-qcm-muted dark:text-muted-foreground" />
              </div>
            );
          })()}
        </div>

        <h1 className="mt-6 text-3xl font-bold text-foreground"><T>{course.title}</T></h1>
        <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">
          <T>{course.category ? `${course.category} · ` : ""}</T>
          <T>{course.instructorName ? `by ${course.instructorName}` : ""}</T>
        </p>

        {course.description && (
          <p className="mt-4 whitespace-pre-line text-foreground/80"><T>{course.description}</T></p>
        )}

        {/* Curriculum */}
        <h2 className="mt-8 text-xl font-semibold text-foreground"><T>Course content</T></h2>
        <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60">
          {course.sections.length} <T>sections · </T>{lessonCount} <T>lessons</T>
        </p>
        <div className="mt-4 space-y-3">
          {course.sections.map((s, i) => (
            <div key={s.id} className="rounded-xl border border-qcm-line bg-card dark:border-white/10">
              <div className="border-b border-qcm-line p-4 font-medium text-foreground dark:border-white/10">
                <T>Section </T>{i + 1}: <T>{s.title}</T>
              </div>
              <ul className="divide-y divide-qcm-line dark:divide-white/10">
                {s.lessons.map((l) => {
                  const open = enrolled || l.isFreePreview;
                  return (
                    <li
                      key={l.id}
                      className={`flex items-center gap-3 p-4 text-sm ${open ? "cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/5" : ""}`}
                      onClick={open ? () => router.push(`/dashboard/courses/${course.slug}/learn`) : undefined}
                    >
                      {doneSet.has(l.id) ? (
                        <CheckCircle2 className="size-4 text-emerald-600" aria-label={tUi("Completed")} data-testid="detail-lesson-check" />
                      ) : open ? (
                        <PlayCircle className="size-4 text-qcm-blue" />
                      ) : (
                        <Lock className="size-4 text-qcm-muted dark:text-muted-foreground" />
                      )}
                      <span className="text-foreground"><T>{l.title}</T></span>
                      {l.isFreePreview && !enrolled && (
                        <span className="ml-auto rounded bg-qcm-teal/15 px-2 py-0.5 text-xs font-medium text-qcm-teal">
                          <T>Free preview</T>
                        </span>
                      )}
                    </li>
                  );
                })}
                {s.lessons.length === 0 && (
                  <li className="p-4 text-sm text-qcm-muted dark:text-muted-foreground"><T>No lessons yet.</T></li>
                )}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Sidebar — enroll/buy */}
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-2xl border border-qcm-line bg-card p-6 dark:border-white/10">
          <p className="text-3xl font-bold text-foreground">
            {isFree ? <T>{"Free"}</T> : `${course.price.toLocaleString()} DZD`}
          </p>
          {!isFree && course.originalPrice && course.discountPercent ? (
            <p className="mt-1 flex items-center gap-2 text-sm">
              <span className="text-qcm-muted line-through dark:text-foreground/50">
                <T>{course.originalPrice.toLocaleString()}</T> <T>DZD</T>
              </span>
              <span className="rounded-full bg-qcm-danger px-2 py-0.5 text-xs font-bold text-white">
                -{course.discountPercent}%
              </span>
            </p>
          ) : null}
          <BuyerCount count={buyers} kind={isFree ? "enrolled" : "bought"} className="mt-3 text-qcm-muted dark:text-muted-foreground" />

          {enrolled ? (
            <>
              <div className="mt-4 flex items-center gap-2 rounded-lg bg-qcm-teal/10 px-4 py-3 text-sm font-medium text-qcm-teal">
                <Check className="size-4" /> <T>You're enrolled</T>
              </div>
              {lessonCount > 0 && (
                <div className="mt-4" data-testid="detail-progress">
                  <div className="flex items-center justify-between text-xs text-qcm-muted dark:text-muted-foreground">
                    <span>{doneCount} <T>of </T>{lessonCount} <T>lessons</T></span>
                    <span className="font-semibold text-foreground">{percent}%</span>
                  </div>
                  <div
                    className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#d3e4fe]/40 dark:bg-white/10"
                    role="progressbar"
                    aria-valuenow={percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={tUi("Course progress")}
                  >
                    <div className={`h-full rounded-full ${allDone ? "bg-emerald-600" : "bg-qcm-blue"}`} style={{ width: `${percent}%` }} />
                  </div>
                </div>
              )}
              <button
                onClick={() => router.push(`/dashboard/courses/${course.slug}/learn`)}
                className="mt-4 w-full rounded-lg bg-qcm-blue py-3 text-sm font-semibold text-white hover:bg-qcm-blue/90"
              >
                {allDone ? <T>{"Review course"}</T> : doneCount > 0 ? <T>{"Continue course"}</T> : <T>{"Go to course"}</T>}
              </button>
              {course.telegramUrl && (
                <a
                  href={course.telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-[#229ED9] py-3 text-sm font-semibold text-[#229ED9] hover:bg-[#229ED9]/5"
                >
                  <Send className="size-4" /> <T>Join the course group</T>
                </a>
              )}
            </>
          ) : (
            <>
              {!isFree && (() => {
                const plans = ([
                  { key: "exam" as SubType, label: "Exam Access", desc: `${course.examDurationDays ?? 30} days`, planPrice: course.priceExam },
                  { key: "yearly" as SubType, label: "Yearly", desc: "365 days", planPrice: course.priceYearly },
                  { key: "lifetime" as SubType, label: "Lifetime ∞", desc: "Forever", planPrice: course.priceLifetime },
                ] as { key: SubType; label: string; desc: string; planPrice: number | null | undefined }[])
                  .filter((p) => p.planPrice !== null && p.planPrice !== undefined);
                if (!plans.length) return null;
                return (
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-qcm-muted dark:text-muted-foreground"><T>Choose your access plan</T></p>
                    <div className="flex flex-col gap-2">
                      {plans.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setSubType(opt.key)}
                          className={`flex items-center justify-between rounded-xl border-2 px-4 py-3 text-left transition-colors ${subType === opt.key ? "border-qcm-blue bg-qcm-blue/5" : "border-qcm-line dark:border-white/15 hover:border-qcm-blue/50"}`}
                        >
                          <div>
                            <p className={`text-sm font-semibold ${subType === opt.key ? "text-qcm-blue" : "text-foreground"}`}><T>{opt.label}</T></p>
                            <p className="text-xs text-qcm-muted dark:text-muted-foreground"><T>{opt.desc}</T></p>
                          </div>
                          <span className={`text-sm font-bold ${subType === opt.key ? "text-qcm-blue" : "text-foreground"}`}>
                            <T>{opt.planPrice!.toLocaleString()}</T> <T>DZD</T>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
              {!isFree && (
                <PromoCodeField
                  watch={subType}
                  onChange={setPromo}
                  check={(c) => previewPromo(c, { kind: "course", refId: course.id, plan: subType })}
                />
              )}
              {freeWithCode && (
                <button
                  onClick={enroll}
                  disabled={pending}
                  data-testid="promo-free-btn"
                  className="mt-4 w-full rounded-lg bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-600/90 disabled:opacity-60"
                >
                  {pending ? <T>{"Processing…"}</T> : <T>{"Get it free with this code"}</T>}
                </button>
              )}
              {payment.openPaymentId && !isFree && (
                <Link
                  href={`/dashboard/payments/${payment.openPaymentId}`}
                  data-testid="open-payment"
                  className="mt-4 block rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-center text-sm font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                >
                  <T>You have a BaridiMob / CCP payment in progress. Continue</T>
                </Link>
              )}
              {(isFree || payment.slickpay) && !freeWithCode && (
              <button
                onClick={enroll}
                disabled={pending}
                className="mt-4 w-full rounded-lg bg-qcm-blue py-3 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
              >
                {pending
                  ? <T>{"Processing…"}</T>
                  : isFree
                  ? <T>{"Enroll for free"}</T>
                  : <T>{"Buy this course"}</T>}
              </button>
              )}
              {!isFree && !freeWithCode && payment.manual.length > 0 && !payment.openPaymentId && (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => setPickingManual((v) => !v)}
                    disabled={pending}
                    data-testid="pay-manual"
                    className="w-full rounded-lg border border-qcm-blue py-3 text-sm font-semibold text-qcm-blue hover:bg-qcm-blue/5 disabled:opacity-60"
                  >
                    <T>Pay with BaridiMob / CCP</T>
                  </button>
                  {pickingManual && (
                    <div className="mt-2 flex flex-col gap-2 rounded-xl border border-qcm-line p-3 dark:border-white/15" data-testid="manual-picker">
                      {payment.manual.includes("baridimob") && (
                        <button type="button" onClick={() => payManually("baridimob")} disabled={pending} data-testid="manual-baridimob" className="rounded-lg bg-qcm-blue/10 px-3 py-2.5 text-left text-sm font-semibold text-qcm-blue hover:bg-qcm-blue/15 disabled:opacity-60">
                          <T>BaridiMob </T><span className="block text-xs font-normal text-qcm-muted dark:text-muted-foreground"><T>You have 20 minutes to send the proof</T></span>
                        </button>
                      )}
                      {payment.manual.includes("ccp") && (
                        <button type="button" onClick={() => payManually("ccp")} disabled={pending} data-testid="manual-ccp" className="rounded-lg bg-qcm-blue/10 px-3 py-2.5 text-left text-sm font-semibold text-qcm-blue hover:bg-qcm-blue/15 disabled:opacity-60">
                          <T>CCP </T><span className="block text-xs font-normal text-qcm-muted dark:text-muted-foreground"><T>You have 24 hours to send the proof</T></span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              {!isFree && !freeWithCode && payment.wallet && (
                <button
                  onClick={payWithWallet}
                  disabled={pending}
                  className="mt-2 w-full rounded-lg border border-qcm-blue py-3 text-sm font-semibold text-qcm-blue hover:bg-qcm-blue/5 disabled:opacity-60"
                >
                  <T>Pay with wallet</T>
                </button>
              )}
              {course.sections.flatMap((s) => s.lessons).some((l) => l.isFreePreview) && (
                <button
                  onClick={() => router.push(`/dashboard/courses/${course.slug}/learn`)}
                  className="mt-2 w-full rounded-lg border border-qcm-teal py-3 text-sm font-semibold text-qcm-teal hover:bg-qcm-teal/5"
                >
                  <T>Watch free preview</T>
                </button>
              )}
              {!isFree && (
                <button
                  onClick={addToCartHandler}
                  disabled={pending || addedToCart}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-qcm-line py-3 text-sm font-semibold text-foreground hover:bg-black/[0.03] disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5"
                >
                  <ShoppingCart className="size-4" />
                  {addedToCart ? <T>{"Added to cart ✓"}</T> : <T>{"Add to cart"}</T>}
                </button>
              )}
              {!isFree && (payment.slickpay || payment.wallet) && (
                <p className="mt-2 text-center text-xs text-qcm-muted dark:text-muted-foreground">
                  {payment.slickpay && payment.wallet
                    ? <T>{"Secure payment via SATIM, or use your wallet balance instantly."}</T>
                    : payment.slickpay
                      ? <T>{"Secure payment via SATIM."}</T>
                      : <T>{"Use your wallet balance instantly."}</T>}
                </p>
              )}
            </>
          )}

          {error && <p className="mt-3 text-sm font-medium text-destructive"><T>{error}</T></p>}
        </div>
      </aside>
    </div>
  );
}
