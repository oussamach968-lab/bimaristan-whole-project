import { creditAmbassador } from "@/lib/ambassadors";
import { adminDb, formatDZ, notify } from "@/lib/manual-payments";
import { confirmPromo, promoFinalFor } from "@/lib/promo-codes";
import { platformPercent } from "@/lib/payouts";

/**
 * One row per confirmed purchase (course, pack, MCQ subscription), whatever the
 * way it was paid. Written right after the purchase is activated. The same
 * purchase can be confirmed twice (SlickPay webhook + the return page), so each
 * row has a unique key and a second write is ignored. The super admins get one
 * bell notification per new row.
 *
 * Recording never blocks a purchase: if it fails, the student still gets access.
 */

export type EventKind = "course" | "pack" | "subscription" | "book";
export type EventMethod = "wallet" | "slickpay" | "baridimob" | "ccp";

export const EVENT_METHOD_LABEL: Record<EventMethod, string> = {
  wallet: "Wallet",
  slickpay: "SlickPay (card)",
  baridimob: "BaridiMob",
  ccp: "CCP",
};
export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  course: "Course",
  pack: "Pack",
  subscription: "MCQ subscription",
  book: "Ebook",
};

/** "Course · Cardio 101", but a subscription's title already says what it is. */
export function eventLabel(kind: EventKind, title: string): string {
  return kind === "subscription" || title.startsWith(EVENT_KIND_LABEL[kind]) ? title : `${EVENT_KIND_LABEL[kind]} · ${title}`;
}

export type NewEvent = {
  kind: EventKind;
  method: EventMethod;
  studentId: string;
  amount: number;
  title: string;
  courseId?: string | null;
  packId?: string | null;
  bookId?: string | null;
  qcmPlanId?: string | null;
  facultyId?: string | null;
  payeeId?: string | null;
  reviewedBy?: string | null;
  manualPaymentId?: string | null;
  key: string;
};

async function courseInstructor(courseId: string): Promise<string | null> {
  const { data } = await adminDb().from("courses").select("instructor_id").eq("id", courseId).maybeSingle();
  return (data as { instructor_id: string | null } | null)?.instructor_id ?? null;
}

/** A pack's money goes to its instructor only when all its courses share one. */
async function packInstructor(packId: string): Promise<string | null> {
  const db = adminDb();
  const { data: items } = await db.from("course_pack_items").select("course_id").eq("pack_id", packId);
  const ids = ((items ?? []) as { course_id: string }[]).map((r) => r.course_id);
  if (ids.length === 0) return null;
  const { data: cs } = await db.from("courses").select("instructor_id").in("id", ids);
  const owners = new Set(((cs ?? []) as { instructor_id: string | null }[]).map((c) => c.instructor_id ?? ""));
  return owners.size === 1 ? [...owners][0] || null : null;
}

async function bookAuthor(bookId: string): Promise<string | null> {
  const { data } = await adminDb().from("books").select("instructor_id").eq("id", bookId).maybeSingle();
  return (data as { instructor_id: string | null } | null)?.instructor_id ?? null;
}

async function planFaculty(planId: string): Promise<string | null> {
  const { data } = await adminDb().from("qcm_plans").select("faculty_id").eq("id", planId).maybeSingle();
  return (data as { faculty_id: string | null } | null)?.faculty_id ?? null;
}

export async function recordPaymentEvent(e: NewEvent): Promise<void> {
  try {
    if (!(e.amount > 0)) return; // free grants are not payments
    const db = adminDb();
    let payee = e.payeeId ?? null;
    if (payee === null && e.payeeId === undefined) {
      if (e.kind === "course" && e.courseId) payee = await courseInstructor(e.courseId);
      if (e.kind === "pack" && e.packId) payee = await packInstructor(e.packId);
      if (e.kind === "book" && e.bookId) payee = await bookAuthor(e.bookId);
    }
    // The commission in force now stays with this sale (changing it later never rewrites history).
    const percent = payee && e.kind !== "subscription" ? await platformPercent(payee) : null;
    let faculty = e.facultyId ?? null;
    if (!faculty && e.kind === "subscription" && e.qcmPlanId) faculty = await planFaculty(e.qcmPlanId);

    const { data, error } = await db
      .from("payment_events")
      .insert({
        kind: e.kind,
        method: e.method,
        student_id: e.studentId,
        amount: e.amount,
        title: e.title,
        course_id: e.courseId ?? null,
        pack_id: e.packId ?? null,
        ...(e.bookId ? { book_id: e.bookId } : {}),
        qcm_plan_id: e.qcmPlanId ?? null,
        faculty_id: faculty,
        payee_id: payee,
        reviewed_by: e.reviewedBy ?? null,
        manual_payment_id: e.manualPaymentId ?? null,
        platform_percent: percent,
        dedupe_key: e.key,
      })
      .select("id")
      .single();
    if (error || !data) return; // already recorded (or table missing): nothing more to do
    const id = (data as { id: string }).id;
    // an MCQ subscription bought through an ambassador's link / code: credit him
    if (e.kind === "subscription") await creditAmbassador({ paymentEventId: id, studentId: e.studentId, amount: e.amount, title: e.title });

    const [{ data: st }, { data: admins }] = await Promise.all([
      db.from("users").select("full_name, email").eq("id", e.studentId).maybeSingle(),
      db.from("users").select("id").eq("role", "super_admin"),
    ]);
    const s = st as { full_name: string | null; email: string | null } | null;
    const who = s?.full_name?.trim() || s?.email || "A student";
    let by = "";
    if (e.reviewedBy) {
      const { data: rv } = await db.from("users").select("full_name, email").eq("id", e.reviewedBy).maybeSingle();
      const r = rv as { full_name: string | null; email: string | null } | null;
      by = ` · accepted by ${r?.full_name?.trim() || r?.email || "a reviewer"}`;
    }
    await notify(((admins ?? []) as { id: string }[]).map((a) => a.id), {
      kind: "payment_confirmed",
      title: `${who} paid ${formatDZ(e.amount)}`,
      body: `${e.title} · ${EVENT_METHOD_LABEL[e.method]}${by}`,
      href: `/dashboard/admin/transactions/${id}`,
      key: `pe:${id}`,
    });
  } catch {
    // never let bookkeeping break a purchase
  }
}

/* ---------------- helpers for the SlickPay confirmations ---------------- */

/** A course paid with SlickPay became active (webhook or return page). */
export async function recordEnrollmentPaid(enrollmentId: string): Promise<void> {
  try {
    const db = adminDb();
    const { data } = await db.from("enrollments").select("id, student_id, course_id, paid_amount").eq("id", enrollmentId).maybeSingle();
    const e = data as { id: string; student_id: string; course_id: string; paid_amount: number | string | null } | null;
    if (!e) return;
    await confirmPromo(`enr:${e.id}`);
    if (e.paid_amount === null) return;
    const { data: c } = await db.from("courses").select("title").eq("id", e.course_id).maybeSingle();
    await recordPaymentEvent({
      kind: "course",
      method: "slickpay",
      studentId: e.student_id,
      amount: Number(e.paid_amount),
      title: (c as { title: string } | null)?.title ?? "Course",
      courseId: e.course_id,
      key: `enr:${e.id}`,
    });
  } catch {
    /* ignore */
  }
}

/** A subscription paid with SlickPay became active (webhook or return page). */
export async function recordSubscriptionPaid(subId: string, reviewedBy?: string): Promise<void> {
  try {
    const db = adminDb();
    const { data } = await db.from("qcm_subscriptions").select("id, user_id, plan_id, faculty_id, year_id, amount").eq("id", subId).maybeSingle();
    const s = data as { id: string; user_id: string; plan_id: string | null; faculty_id: string | null; year_id: string | null; amount: number | string | null } | null;
    if (!s) return;
    await confirmPromo(`sub:${s.id}`);
    let label = "MCQ subscription";
    if (s.year_id) {
      const { data: y } = await db.from("qcm_years").select("label").eq("id", s.year_id).maybeSingle();
      if ((y as { label: string } | null)?.label) label += ` · ${(y as { label: string }).label}`;
    }
    await recordPaymentEvent({
      kind: "subscription",
      method: "slickpay",
      studentId: s.user_id,
      amount: Number(s.amount ?? 0),
      title: label,
      qcmPlanId: s.plan_id,
      facultyId: s.faculty_id,
      payeeId: null,
      reviewedBy: reviewedBy ?? null,
      key: `sub:${s.id}`,
    });
  } catch {
    /* ignore */
  }
}

/** A pack was paid (SlickPay: key = invoice id; wallet: key = wallet transaction). */
export async function recordPackPaid(packId: string, studentId: string, method: EventMethod, key: string): Promise<void> {
  try {
    const { data } = await adminDb().from("course_packs").select("title, price").eq("id", packId).maybeSingle();
    const p = data as { title: string; price: number | string | null } | null;
    if (!p) return;
    await confirmPromo(key);
    const withCode = await promoFinalFor(key);
    await recordPaymentEvent({
      kind: "pack",
      method,
      studentId,
      amount: withCode ?? Number(p.price ?? 0),
      title: p.title,
      packId,
      key,
    });
  } catch {
    /* ignore */
  }
}

/** Title for a subscription bought with the wallet / manual: "MCQ subscription · 3ème année". */
export async function subscriptionTitle(yearId: string | null): Promise<string> {
  if (!yearId) return "MCQ subscription";
  const { data } = await adminDb().from("qcm_years").select("label").eq("id", yearId).maybeSingle();
  const l = (data as { label: string } | null)?.label;
  return l ? `MCQ subscription · ${l}` : "MCQ subscription";
}

/** A book paid with SlickPay became active (webhook or return page). */
export async function recordBookPaid(purchaseId: string, invoiceId: string): Promise<void> {
  try {
    const db = adminDb();
    const { data } = await db.from("book_purchases").select("id, student_id, book_id, plan, paid_amount").eq("id", purchaseId).maybeSingle();
    const p = data as { id: string; student_id: string; book_id: string; plan: string; paid_amount: number | string | null } | null;
    if (!p) return;
    await confirmPromo(`book:${p.id}`);
    if (p.paid_amount === null) return;
    const { data: b } = await db.from("books").select("title").eq("id", p.book_id).maybeSingle();
    await recordPaymentEvent({
      kind: "book",
      method: "slickpay",
      studentId: p.student_id,
      amount: Number(p.paid_amount),
      title: (b as { title: string } | null)?.title ?? "Ebook",
      bookId: p.book_id,
      key: `book:${p.id}:${invoiceId}`,
    });
  } catch {
    /* ignore */
  }
}
