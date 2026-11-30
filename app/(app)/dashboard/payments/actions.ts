"use server";

import { recordPaymentEvent } from "@/lib/payment-events";
import { cancelPromo, checkPromo, confirmPromo, holdPromo, type PromoCheck } from "@/lib/promo-codes";

type OkPromo = Extract<PromoCheck, { ok: true }>;

/** Check a promo code for a BaridiMob / CCP payment. A code that makes it free must use the "get it free" button. */
async function manualPromo(
  code: string | null | undefined,
  studentId: string,
  kind: "course" | "subscription" | "book",
  refId: string,
  amount: number
): Promise<{ ok: true; promo: OkPromo | null } | { ok: false; error: string }> {
  if (!code) return { ok: true, promo: null };
  const c = await checkPromo({ code, studentId, kind, refId, amount });
  if (!c.ok) return c;
  if (c.final <= 0) return { ok: false, error: "With this code it's free: use the \"Get it free\" button instead." };
  return { ok: true, promo: c };
}
import { revalidatePath } from "next/cache";
import { activateBook, bookAccess, bookById, bookPlans } from "@/lib/books";
import { bookPackById, bookPackManual, grantBookPack, packAlreadyCovered, packPlan } from "@/lib/book-packs";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser, requireUser } from "@/lib/supabase/auth";
import { effectivePrice } from "@/lib/pricing";
import { DURATION_DAYS, DURATION_LABEL, type PlanDuration } from "@/lib/subscription-types";
import { planPurchaseError } from "@/lib/subscription-scope";
import {
  COURSE_PLAN_LABEL,
  METHOD_LABEL,
  PAYMENT_COLUMNS,
  UUID_RE,
  WINDOW_MINUTES,
  accountNumber,
  adminDb,
  canReviewPayment,
  cleanAccount,
  expireOverdue,
  methodsOf,
  myFacultyIds,
  notify,
  resolveCoursePayee,
  resolveSubscriptionPayee,
  type CoursePlan,
  type ManualMethod,
  type PaymentRow,
} from "@/lib/manual-payments";

export type StartResult = { ok: true; paymentId: string; resumed?: boolean } | { ok: false; error: string };
export type SimpleResult = { ok: true } | { ok: false; error: string };

const isMethod = (m: unknown): m is ManualMethod => m === "baridimob" || m === "ccp";
const isPlan = (p: unknown): p is CoursePlan => p === "exam" || p === "yearly" || p === "lifetime";

/** If this student already has an open request for the same thing, hand it back instead of making another. */
async function findOpen(studentId: string, kind: "course" | "subscription" | "book", courseId?: string): Promise<string | null> {
  let q = adminDb()
    .from("manual_payments")
    .select("id")
    .eq("student_id", studentId)
    .eq("kind", kind)
    .in("status", ["awaiting_proof", "submitted"]);
  if (kind === "course" && courseId) q = q.eq("course_id", courseId);
  if (kind === "book" && courseId) q = q.eq("book_id", courseId);
  const { data } = await q.limit(1);
  return ((data ?? []) as { id: string }[])[0]?.id ?? null;
}

async function insertPayment(row: Record<string, unknown>, studentId: string, kind: "course" | "subscription" | "book", courseId?: string): Promise<StartResult> {
  const { data, error } = await adminDb().from("manual_payments").insert(row).select("id").single();
  if (error) {
    // two taps at once: the database allows only one open request, so reuse it
    const open = await findOpen(studentId, kind, courseId);
    if (open) return { ok: true, paymentId: open, resumed: true };
    return { ok: false, error: "Could not start the payment. Please try again." };
  }
  return { ok: true, paymentId: (data as { id: string }).id };
}

/* ------------------------------- student: start ------------------------------ */

export async function startManualCoursePayment(courseId: string, plan: string, method: string, promoCode?: string | null): Promise<StartResult> {
  const user = await requireUser();
  if (!UUID_RE.test(courseId) || !isPlan(plan) || !isMethod(method)) return { ok: false, error: "Something is wrong with this request." };
  await expireOverdue(user.id);

  const db = adminDb();
  const { data: c } = await db
    .from("courses")
    .select("id, title, price, price_exam, price_yearly, price_lifetime, status, discount_percent, discount_until, instructor_id, payment_methods")
    .eq("id", courseId)
    .maybeSingle();
  const course = c as {
    id: string; title: string; price: number | string | null; price_exam: number | null; price_yearly: number | null; price_lifetime: number | null;
    status: string; discount_percent: number | null; discount_until: string | null; instructor_id: string | null; payment_methods: string[] | null;
  } | null;
  if (!course || course.status !== "published") return { ok: false, error: "This course isn't available." };
  if (!(course.payment_methods ?? []).includes("manual")) return { ok: false, error: "This course can't be paid by BaridiMob / CCP." };

  const { data: enr } = await db.from("enrollments").select("id").eq("student_id", user.id).eq("course_id", courseId).eq("status", "active").limit(1);
  if (((enr ?? []) as unknown[]).length > 0) return { ok: false, error: "You already have access to this course." };

  const open = await findOpen(user.id, "course", courseId);
  if (open) return { ok: true, paymentId: open, resumed: true };

  const planPrice = { exam: course.price_exam, yearly: course.price_yearly, lifetime: course.price_lifetime }[plan];
  const price = planPrice !== null && planPrice !== undefined ? Number(planPrice) : effectivePrice(course.price, course.discount_percent, course.discount_until).finalDZD;
  if (!(price > 0)) return { ok: false, error: "This course is free, just enroll." };
  const pc = await manualPromo(promoCode, user.id, "course", course.id, price);
  if (!pc.ok) return pc;

  const payee = await resolveCoursePayee(course.instructor_id);
  if (!payee) return { ok: false, error: "This course can't be paid by BaridiMob / CCP right now." };
  if (!methodsOf(payee.account).includes(method)) return { ok: false, error: `${METHOD_LABEL[method]} isn't available for this course.` };

  const started = await insertPayment(
    {
      kind: "course",
      method,
      student_id: user.id,
      amount: pc.promo ? pc.promo.final : price,
      title: `${course.title} · ${COURSE_PLAN_LABEL[plan]}`,
      course_id: course.id,
      course_plan: plan,
      payee_id: payee.userId,
      payee_holder: payee.account.holderName,
      payee_account: accountNumber(payee.account, method),
      expires_at: new Date(Date.now() + WINDOW_MINUTES[method] * 60_000).toISOString(),
    },
    user.id,
    "course",
    course.id
  );
  if (started.ok && !started.resumed && pc.promo) {
    await holdPromo(`mp:${started.paymentId}`, pc.promo, { studentId: user.id, kind: "course", refId: course.id, title: course.title, method, used: false });
  }
  return started;
}

/** BaridiMob / CCP for an ebook: paid to the book's author, who confirms it. */
export async function startManualBookPayment(bookId: string, plan: string, method: string, promoCode?: string | null): Promise<StartResult> {
  const user = await requireUser();
  if (!UUID_RE.test(bookId) || !isPlan(plan) || !isMethod(method)) return { ok: false, error: "Something is wrong with this request." };
  await expireOverdue(user.id);
  const book = await bookById(bookId);
  if (!book || book.status !== "published") return { ok: false, error: "This book isn't available." };
  if (!(book.payment_methods ?? []).includes("manual")) return { ok: false, error: "This book can't be paid by BaridiMob / CCP." };
  const access = await bookAccess(user, book);
  if (access.full) return { ok: false, error: "You already have this book." };

  const open = await findOpen(user.id, "book", book.id);
  if (open) return { ok: true, paymentId: open, resumed: true };

  const found = bookPlans(book).find((p) => p.plan === plan);
  if (!found) return { ok: false, error: "That plan is not available." };
  if (!(found.price > 0)) return { ok: false, error: "This plan is free, just get it." };
  const pc = await manualPromo(promoCode, user.id, "book", book.id, found.price);
  if (!pc.ok) return pc;

  const payee = await resolveCoursePayee(book.instructor_id);
  if (!payee) return { ok: false, error: "This book can't be paid by BaridiMob / CCP right now." };
  if (!methodsOf(payee.account).includes(method)) return { ok: false, error: `${METHOD_LABEL[method]} isn't available for this book.` };

  const started = await insertPayment(
    {
      kind: "book",
      method,
      student_id: user.id,
      amount: pc.promo ? pc.promo.final : found.price,
      title: `${book.title} · ${COURSE_PLAN_LABEL[plan]}`,
      book_id: book.id,
      course_plan: plan,
      payee_id: payee.userId,
      payee_holder: payee.account.holderName,
      payee_account: accountNumber(payee.account, method),
      expires_at: new Date(Date.now() + WINDOW_MINUTES[method] * 60_000).toISOString(),
    },
    user.id,
    "book",
    book.id
  );
  if (started.ok && !started.resumed && pc.promo) {
    await holdPromo(`mp:${started.paymentId}`, pc.promo, { studentId: user.id, kind: "book", refId: book.id, title: book.title, method, used: false });
  }
  return started;
}

/** BaridiMob / CCP for an ebook pack: only when all its books are by one author, who confirms it. */
export async function startManualBookPackPayment(packId: string, plan: string, method: string): Promise<StartResult> {
  const user = await requireUser();
  if (!UUID_RE.test(packId) || !isMethod(method) || !isPlan(plan)) return { ok: false, error: "Something is wrong with this request." };
  await expireOverdue(user.id);
  const pack = await bookPackById(packId);
  if (!pack || !pack.active || pack.books.length < 2) return { ok: false, error: "This pack isn't available." };
  const chosen = packPlan(pack, plan);
  if (!chosen) return { ok: false, error: "That option is not available." };
  if (!(chosen.price > 0)) return { ok: false, error: "This option is free, just get it." };
  if (await packAlreadyCovered(user.id, pack, chosen.plan)) return { ok: false, error: "You already have every book of this pack." };

  const { data: op } = await adminDb()
    .from("manual_payments")
    .select("id")
    .eq("student_id", user.id)
    .eq("book_pack_id", pack.id)
    .in("status", ["awaiting_proof", "submitted"])
    .limit(1);
  const openId = ((op ?? []) as { id: string }[])[0]?.id;
  if (openId) return { ok: true, paymentId: openId, resumed: true };

  const manual = await bookPackManual(pack);
  if (!manual) return { ok: false, error: "This pack can't be paid by BaridiMob / CCP." };
  if (!manual.methods.includes(method)) return { ok: false, error: `${METHOD_LABEL[method]} isn't available for this pack.` };

  const { data, error } = await adminDb()
    .from("manual_payments")
    .insert({
      kind: "book",
      method,
      student_id: user.id,
      amount: chosen.price,
      title: `${pack.title} (ebook pack, ${pack.books.length} books) · ${COURSE_PLAN_LABEL[chosen.plan]}`,
      book_pack_id: pack.id,
      course_plan: chosen.plan,
      payee_id: manual.payee.userId,
      payee_holder: manual.payee.account.holderName,
      payee_account: accountNumber(manual.payee.account, method),
      expires_at: new Date(Date.now() + WINDOW_MINUTES[method] * 60_000).toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) {
    const { data: again } = await adminDb().from("manual_payments").select("id").eq("student_id", user.id).eq("book_pack_id", pack.id).in("status", ["awaiting_proof", "submitted"]).limit(1);
    const id = ((again ?? []) as { id: string }[])[0]?.id;
    return id ? { ok: true, paymentId: id, resumed: true } : { ok: false, error: "Could not start the payment. Please try again." };
  }
  return { ok: true, paymentId: (data as { id: string }).id };
}

export async function startManualSubscription(planId: string, method: string, promoCode?: string | null): Promise<StartResult> {
  const user = await requireUser();
  if (!UUID_RE.test(planId) || !isMethod(method)) return { ok: false, error: "Something is wrong with this request." };
  await expireOverdue(user.id);

  const db = adminDb();
  const { data: p } = await db.from("qcm_plans").select("id, faculty_id, year_id, duration, price, is_active").eq("id", planId).maybeSingle();
  const plan = p as { id: string; faculty_id: string; year_id: string; duration: PlanDuration; price: number | string; is_active: boolean } | null;
  if (!plan || !plan.is_active) return { ok: false, error: "That plan is not available." };

  const scopeErr = await planPurchaseError(user, plan);
  if (scopeErr) return { ok: false, error: scopeErr };

  const open = await findOpen(user.id, "subscription");
  if (open) return { ok: true, paymentId: open, resumed: true };

  const amount = Number(plan.price);
  if (!(amount > 0)) return { ok: false, error: "This plan is free." };
  const pc = await manualPromo(promoCode, user.id, "subscription", plan.id, amount);
  if (!pc.ok) return pc;

  const payee = await resolveSubscriptionPayee(plan.faculty_id);
  if (!payee) return { ok: false, error: "Payment by BaridiMob / CCP isn't set up for your faculty yet." };
  if (!methodsOf(payee.account).includes(method)) return { ok: false, error: `${METHOD_LABEL[method]} isn't available for this faculty.` };

  const started = await insertPayment(
    {
      kind: "subscription",
      method,
      student_id: user.id,
      amount: pc.promo ? pc.promo.final : amount,
      title: `QCM subscription · ${DURATION_LABEL[plan.duration]}`,
      qcm_plan_id: plan.id,
      faculty_id: plan.faculty_id,
      year_id: plan.year_id,
      payee_id: payee.userId,
      payee_holder: payee.account.holderName,
      payee_account: accountNumber(payee.account, method),
      expires_at: new Date(Date.now() + WINDOW_MINUTES[method] * 60_000).toISOString(),
    },
    user.id,
    "subscription"
  );
  if (started.ok && !started.resumed && pc.promo) {
    await holdPromo(`mp:${started.paymentId}`, pc.promo, { studentId: user.id, kind: "subscription", refId: plan.id, title: `QCM subscription · ${DURATION_LABEL[plan.duration]}`, method, used: false });
  }
  return started;
}

/* ------------------------------ student: proof ------------------------------- */

const MAX_PROOF_BYTES = 4 * 1024 * 1024;

function imageType(b: Uint8Array): { ext: string; mime: string } | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: "webp", mime: "image/webp" };
  return null;
}

export async function submitPaymentProof(paymentId: string, formData: FormData): Promise<SimpleResult> {
  const user = await requireUser();
  if (!UUID_RE.test(paymentId)) return { ok: false, error: "Payment not found." };
  const file = formData.get("proof");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose the photo of your payment receipt first." };
  if (file.size > MAX_PROOF_BYTES) return { ok: false, error: "That photo is too big (4 MB at most). Try a screenshot instead." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = imageType(bytes);
  if (!type) return { ok: false, error: "Send a photo or screenshot (JPG, PNG or WebP)." };

  const db = adminDb();
  const { data } = await db.from("manual_payments").select(PAYMENT_COLUMNS).eq("id", paymentId).maybeSingle();
  const p = data as PaymentRow | null;
  if (!p || p.student_id !== user.id) return { ok: false, error: "Payment not found." };
  if (p.status === "submitted") return { ok: false, error: "You already sent the proof. It is waiting for review." };
  if (p.status !== "awaiting_proof") return { ok: false, error: "This payment is closed. Start a new one." };
  if (new Date(p.expires_at).getTime() < Date.now()) {
    await expireOverdue(user.id);
    return { ok: false, error: "Time is up for this payment. Start a new one." };
  }

  const path = `${user.id}/${paymentId}.${type.ext}`;
  const { error: upErr } = await createAdminClient().storage.from("payment-proofs").upload(path, bytes, { contentType: type.mime, upsert: true });
  if (upErr) return { ok: false, error: "The photo could not be saved. Please try again." };

  const { data: done } = await db
    .from("manual_payments")
    .update({ status: "submitted", proof_path: path, proof_submitted_at: new Date().toISOString() })
    .eq("id", paymentId)
    .eq("status", "awaiting_proof")
    .gt("expires_at", new Date().toISOString())
    .select("id");
  if (((done ?? []) as unknown[]).length === 0) return { ok: false, error: "Time is up for this payment. Start a new one." };

  // tell the people who can approve it
  const reviewers = new Set<string>();
  if (p.payee_id) reviewers.add(p.payee_id);
  if (p.kind === "subscription" && p.faculty_id) {
    const { data: fa } = await db.from("faculty_admins").select("user_id").eq("faculty_id", p.faculty_id);
    for (const r of (fa ?? []) as { user_id: string }[]) reviewers.add(r.user_id);
  }
  await notify(Array.from(reviewers), {
    kind: "payment_review",
    title: "A payment is waiting for your check",
    body: `${user.full_name || "A student"} sent a ${METHOD_LABEL[p.method]} proof for ${p.title} (${Number(p.amount).toLocaleString("en-US")} DZD).`,
    href: "/dashboard/payments/review",
    key: `mp:${p.id}:submitted`,
  });

  revalidatePath(`/dashboard/payments/${paymentId}`);
  revalidatePath("/dashboard/payments/review");
  return { ok: true };
}

export async function cancelManualPayment(paymentId: string): Promise<SimpleResult> {
  const user = await requireUser();
  if (!UUID_RE.test(paymentId)) return { ok: false, error: "Payment not found." };
  const { data } = await adminDb()
    .from("manual_payments")
    .update({ status: "cancelled" })
    .eq("id", paymentId)
    .eq("student_id", user.id)
    .eq("status", "awaiting_proof")
    .select("id");
  if (((data ?? []) as unknown[]).length === 0) return { ok: false, error: "This payment can't be cancelled any more." };
  await cancelPromo(`mp:${paymentId}`);
  revalidatePath("/dashboard/payments");
  return { ok: true };
}

/* ------------------------------- reviewers: decide --------------------------- */

async function loadForReview(id: string): Promise<{ ok: true; p: PaymentRow; me: { id: string; role: string; name: string } } | { ok: false; error: string }> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "You must be signed in." };
  if (!UUID_RE.test(id)) return { ok: false, error: "Payment not found." };
  if (!["super_admin", "admin", "instructor"].includes(me.role)) return { ok: false, error: "You can't review payments." };
  const { data } = await adminDb().from("manual_payments").select(PAYMENT_COLUMNS).eq("id", id).maybeSingle();
  const p = data as PaymentRow | null;
  if (!p) return { ok: false, error: "Payment not found." };
  const faculties = me.role === "admin" ? await myFacultyIds(me.id) : [];
  if (!canReviewPayment(me, p, faculties)) return { ok: false, error: "This payment isn't yours to review." };
  return { ok: true, p, me: { id: me.id, role: me.role, name: me.full_name ?? "" } };
}

/** "Paid": the money arrived. Activates the course / subscription for the student. */
export async function approveManualPayment(id: string): Promise<SimpleResult> {
  const r = await loadForReview(id);
  if (!r.ok) return r;
  const { p, me } = r;
  const db = adminDb();

  // Only one person can win this step, even if two click at the same time.
  const now = new Date().toISOString();
  const { data: won } = await db
    .from("manual_payments")
    .update({ status: "approved", reviewed_by: me.id, reviewed_at: now })
    .eq("id", id)
    .eq("status", "submitted")
    .select("id");
  if (((won ?? []) as unknown[]).length === 0) return { ok: false, error: "This payment was already handled." };

  const undo = async (message: string): Promise<SimpleResult> => {
    await db.from("manual_payments").update({ status: "submitted", reviewed_by: null, reviewed_at: null }).eq("id", id);
    return { ok: false, error: message };
  };

  try {
    if (p.kind === "course" && p.course_id) {
      const { data: ex } = await db.from("enrollments").select("id").eq("student_id", p.student_id).eq("course_id", p.course_id).limit(1);
      const existing = ((ex ?? []) as { id: string }[])[0]?.id;
      let enrollmentId = existing ?? null;
      if (existing) {
        const { error } = await db.from("enrollments").update({ status: "active", source: "purchase" }).eq("id", existing);
        if (error) return await undo("Could not activate the course. Nothing was changed, try again.");
      } else {
        const { data: ins, error } = await db.from("enrollments").insert({ student_id: p.student_id, course_id: p.course_id, source: "purchase", status: "active" }).select("id").single();
        if (error) return await undo("Could not activate the course. Nothing was changed, try again.");
        enrollmentId = (ins as { id: string }).id;
      }
      await db.from("manual_payments").update({ enrollment_id: enrollmentId }).eq("id", id);
    } else if (p.kind === "book" && p.book_pack_id) {
      const pack = await bookPackById(p.book_pack_id);
      if (!pack || pack.books.length === 0) return await undo("This ebook pack no longer exists.");
      const g = await grantBookPack({
        pack,
        plan: (p.course_plan ?? "lifetime") as CoursePlan,
        studentId: p.student_id,
        amount: Number(p.amount),
        method: p.method,
        key: `mp:${p.id}`,
        payeeId: p.payee_id,
        reviewedBy: me.id,
        manualPaymentId: p.id,
      });
      if (!g.ok) return await undo("Could not open the books. Nothing was changed, try again.");
    } else if (p.kind === "book" && p.book_id) {
      const g = await activateBook({ bookId: p.book_id, studentId: p.student_id, plan: (p.course_plan ?? "yearly") as CoursePlan, source: "purchase", paidAmount: Number(p.amount) });
      if (!g.ok) return await undo("Could not open the book. Nothing was changed, try again.");
      await db.from("manual_payments").update({ book_purchase_id: g.id }).eq("id", id);
    } else if (p.kind === "subscription" && p.qcm_plan_id) {
      const { data: pl } = await db.from("qcm_plans").select("id, faculty_id, year_id, duration").eq("id", p.qcm_plan_id).maybeSingle();
      const plan = pl as { id: string; faculty_id: string; year_id: string; duration: PlanDuration } | null;
      if (!plan) return await undo("The plan of this subscription no longer exists.");
      const start = new Date();
      const { data: sub, error } = await db
        .from("qcm_subscriptions")
        .insert({
          user_id: p.student_id,
          plan_id: plan.id,
          faculty_id: plan.faculty_id,
          year_id: plan.year_id,
          status: "active",
          amount: Number(p.amount),
          starts_at: start.toISOString(),
          expires_at: new Date(start.getTime() + DURATION_DAYS[plan.duration] * 86_400_000).toISOString(),
        })
        .select("id")
        .single();
      if (error) return await undo("Could not activate the subscription. Nothing was changed, try again.");
      await db.from("manual_payments").update({ subscription_id: (sub as { id: string }).id }).eq("id", id);
    } else {
      return await undo("This payment has nothing to activate.");
    }
  } catch {
    return await undo("Something went wrong. Nothing was changed, try again.");
  }

  await confirmPromo(`mp:${p.id}`);
  // an ebook pack records one sale per book (done by grantBookPack above)
  if (!p.book_pack_id) await recordPaymentEvent({
    kind: p.kind,
    method: p.method,
    studentId: p.student_id,
    amount: Number(p.amount),
    title: p.title,
    courseId: p.course_id,
    bookId: p.book_id,
    qcmPlanId: p.qcm_plan_id,
    facultyId: p.faculty_id,
    payeeId: p.payee_id,
    reviewedBy: me.id,
    manualPaymentId: p.id,
    key: `mp:${p.id}`,
  });
  await notify([p.student_id], {
    kind: "payment_approved",
    title: "Your payment was confirmed",
    body: `${p.title} is now active. Thank you!`,
    href: p.kind === "course" ? "/dashboard/courses" : p.kind === "book" ? "/dashboard/books" : "/dashboard/qcm",
    key: `mp:${p.id}:approved`,
  });
  revalidatePath("/dashboard/payments/review");
  revalidatePath("/dashboard/courses");
  revalidatePath("/dashboard/books");
  revalidatePath("/dashboard/subscriptions");
  revalidatePath("/dashboard/qcm");
  return { ok: true };
}

export async function rejectManualPayment(id: string, reason: string): Promise<SimpleResult> {
  const r = await loadForReview(id);
  if (!r.ok) return r;
  const { p, me } = r;
  const why = String(reason ?? "").replace(/\s+/g, " ").trim();
  if (why.length < 3) return { ok: false, error: "Write a short reason so the student knows what to fix." };
  if (why.length > 300) return { ok: false, error: "Keep the reason under 300 letters." };

  const { data } = await adminDb()
    .from("manual_payments")
    .update({ status: "rejected", reviewed_by: me.id, reviewed_at: new Date().toISOString(), reject_reason: why })
    .eq("id", id)
    .eq("status", "submitted")
    .select("id");
  if (((data ?? []) as unknown[]).length === 0) return { ok: false, error: "This payment was already handled." };
  await cancelPromo(`mp:${p.id}`);

  await notify([p.student_id], {
    kind: "payment_rejected",
    title: "Your payment was not accepted",
    body: `${p.title}: ${why}`,
    href: `/dashboard/payments/${p.id}`,
    key: `mp:${p.id}:rejected`,
  });
  revalidatePath("/dashboard/payments/review");
  return { ok: true };
}

/* ------------------------------ staff payment account ------------------------ */

async function saveAccount(targetId: string, formData: FormData): Promise<SimpleResult> {
  const c = cleanAccount({
    holderName: String(formData.get("holder_name") ?? ""),
    baridimobRip: String(formData.get("baridimob_rip") ?? ""),
    ccpNumber: String(formData.get("ccp_number") ?? ""),
    ccpKey: String(formData.get("ccp_key") ?? ""),
  });
  if (!c.ok) return c;
  const db = adminDb();
  const row = { ...c.value, updated_at: new Date().toISOString() };
  const { data: ex } = await db.from("staff_payment_accounts").select("user_id").eq("user_id", targetId).maybeSingle();
  const { error } = ex
    ? await db.from("staff_payment_accounts").update(row).eq("user_id", targetId)
    : await db.from("staff_payment_accounts").insert({ user_id: targetId, ...row });
  if (error) return { ok: false, error: "Could not save the account. Please try again." };
  revalidatePath("/dashboard/payments/account");
  revalidatePath("/dashboard/admin/users");
  return { ok: true };
}

/** An instructor / admin saves their own BaridiMob / CCP account. */
export async function saveMyPaymentAccount(_prev: SimpleResult | undefined, formData: FormData): Promise<SimpleResult> {
  const me = await getAppUser();
  if (!me || !["super_admin", "admin", "instructor"].includes(me.role)) return { ok: false, error: "Only instructors and admins have a payment account." };
  return saveAccount(me.id, formData);
}

/** The super admin saves the account of any team member. */
export async function saveStaffPaymentAccount(targetUserId: string, formData: FormData): Promise<SimpleResult> {
  const me = await getAppUser();
  if (!me || me.role !== "super_admin") return { ok: false, error: "Only a super admin can do this." };
  if (!UUID_RE.test(targetUserId)) return { ok: false, error: "Team member not found." };
  return saveAccount(targetUserId, formData);
}

/* ------------------------------ course payment ways -------------------------- */

/** Which ways of paying an instructor allows for one of their courses. */
export async function setCoursePaymentMethods(courseId: string, methods: string[]): Promise<SimpleResult> {
  const me = await getAppUser();
  if (!me || !["super_admin", "admin", "instructor"].includes(me.role)) return { ok: false, error: "Not allowed." };
  if (!UUID_RE.test(courseId)) return { ok: false, error: "Course not found." };
  const ways = Array.from(new Set((Array.isArray(methods) ? methods : []).filter((m) => ["slickpay", "manual", "wallet"].includes(m))));
  if (ways.length === 0) return { ok: false, error: "Keep at least one way to pay." };
  const db = adminDb();
  const { data } = await db.from("courses").select("id, instructor_id").eq("id", courseId).maybeSingle();
  const c = data as { id: string; instructor_id: string | null } | null;
  if (!c) return { ok: false, error: "Course not found." };
  if (me.role === "instructor" && c.instructor_id !== me.id) return { ok: false, error: "This isn't your course." };
  if (ways.includes("manual") && !(await resolveCoursePayee(c.instructor_id))) {
    return { ok: false, error: "Add the BaridiMob / CCP account of this course's instructor first (Payment account page)." };
  }
  const { error } = await db.from("courses").update({ payment_methods: ways }).eq("id", courseId);
  if (error) return { ok: false, error: "Could not save. Please try again." };
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  revalidatePath("/dashboard/courses", "layout");
  return { ok: true };
}

/* --------------------------- faculty responsibles ---------------------------- */

export async function addFacultyAdmin(facultyId: string, userId: string): Promise<SimpleResult> {
  const me = await getAppUser();
  if (!me || me.role !== "super_admin") return { ok: false, error: "Only a super admin can do this." };
  if (!UUID_RE.test(facultyId) || !UUID_RE.test(userId)) return { ok: false, error: "Something is wrong with this request." };
  const db = adminDb();
  const { data: u } = await db.from("users").select("id, role").eq("id", userId).maybeSingle();
  const target = u as { id: string; role: string } | null;
  if (!target || target.role !== "admin") return { ok: false, error: "Only an admin can be made responsible for a faculty." };
  const { error } = await db.from("faculty_admins").insert({ faculty_id: facultyId, user_id: userId });
  if (error && !/duplicate|unique/i.test(error.message)) return { ok: false, error: "Could not save. Please try again." };
  revalidatePath("/dashboard/admin/faculty-admins");
  return { ok: true };
}

export async function removeFacultyAdmin(facultyId: string, userId: string): Promise<SimpleResult> {
  const me = await getAppUser();
  if (!me || me.role !== "super_admin") return { ok: false, error: "Only a super admin can do this." };
  if (!UUID_RE.test(facultyId) || !UUID_RE.test(userId)) return { ok: false, error: "Something is wrong with this request." };
  const { error } = await adminDb().from("faculty_admins").delete().eq("faculty_id", facultyId).eq("user_id", userId);
  if (error) return { ok: false, error: "Could not remove. Please try again." };
  revalidatePath("/dashboard/admin/faculty-admins");
  return { ok: true };
}

