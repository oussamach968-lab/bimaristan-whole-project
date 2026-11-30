import { createAdminClient } from "@/lib/supabase/server";
import { adminDb, getAccount, methodsOf } from "@/lib/manual-payments";
import type { EventKind, EventMethod } from "@/lib/payment-events";

/**
 * Super-admin views of confirmed payments and of instructors' earnings.
 * Callers MUST check the user is a super admin first (pages use requireRole).
 */

export const METHODS: EventMethod[] = ["wallet", "slickpay", "baridimob", "ccp"];
export const KINDS: EventKind[] = ["course", "pack", "book", "subscription"];

type EventRow = {
  id: string;
  kind: EventKind;
  method: EventMethod;
  student_id: string;
  amount: number | string;
  title: string;
  course_id: string | null;
  pack_id: string | null;
  qcm_plan_id: string | null;
  faculty_id: string | null;
  payee_id: string | null;
  reviewed_by: string | null;
  manual_payment_id: string | null;
  created_at: string;
};
const EVENT_COLS =
  "id, kind, method, student_id, amount, title, course_id, pack_id, book_id, qcm_plan_id, faculty_id, payee_id, reviewed_by, manual_payment_id, created_at";

export type Person = { id: string; name: string; email: string | null; phone: string | null; role: string | null };

async function people(ids: (string | null)[]): Promise<Map<string, Person>> {
  const list = [...new Set(ids.filter(Boolean))] as string[];
  const out = new Map<string, Person>();
  for (let i = 0; i < list.length; i += 200) {
    const { data } = await adminDb().from("users").select("id, full_name, email, phone, role").in("id", list.slice(i, i + 200));
    for (const u of (data ?? []) as { id: string; full_name: string | null; email: string | null; phone: string | null; role: string | null }[]) {
      out.set(u.id, { id: u.id, name: u.full_name?.trim() || u.email || "Unknown", email: u.email, phone: u.phone, role: u.role });
    }
  }
  return out;
}

async function facultyNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const list = [...new Set(ids.filter(Boolean))] as string[];
  const out = new Map<string, string>();
  if (!list.length) return out;
  const { data } = await adminDb().from("qcm_faculties").select("id, name").in("id", list);
  for (const f of (data ?? []) as { id: string; name: string }[]) out.set(f.id, f.name);
  return out;
}

export type Tx = {
  id: string;
  kind: EventKind;
  method: EventMethod;
  amount: number;
  title: string;
  createdAt: string;
  student: Person | null;
  payee: Person | null;
  reviewer: Person | null;
  facultyName: string | null;
  courseId: string | null;
};

function toTx(r: EventRow, ppl: Map<string, Person>, facs: Map<string, string>): Tx {
  return {
    id: r.id,
    kind: r.kind,
    method: r.method,
    amount: Number(r.amount),
    title: r.title,
    createdAt: r.created_at,
    student: ppl.get(r.student_id) ?? null,
    payee: r.payee_id ? ppl.get(r.payee_id) ?? null : null,
    reviewer: r.reviewed_by ? ppl.get(r.reviewed_by) ?? null : null,
    facultyName: r.faculty_id ? facs.get(r.faculty_id) ?? null : null,
    courseId: r.course_id,
  };
}

export type TxFilters = { method: EventMethod | null; kind: EventKind | null; days: number | null; payee: string | null };

export type Totals = { count: number; amount: number; byMethod: Record<EventMethod, { count: number; amount: number }> };

function emptyTotals(): Totals {
  return {
    count: 0,
    amount: 0,
    byMethod: { wallet: { count: 0, amount: 0 }, slickpay: { count: 0, amount: 0 }, baridimob: { count: 0, amount: 0 }, ccp: { count: 0, amount: 0 } },
  };
}

function addTo(t: Totals, method: EventMethod, amount: number) {
  t.count += 1;
  t.amount += amount;
  if (t.byMethod[method]) {
    t.byMethod[method].count += 1;
    t.byMethod[method].amount += amount;
  }
}

/** Confirmed payments, newest first, with totals for the same filters. */
export async function listTransactions(f: TxFilters, limit = 100): Promise<{ rows: Tx[]; totals: Totals; more: boolean }> {
  const db = adminDb();
  let q = db.from("payment_events").select(EVENT_COLS);
  if (f.method) q = q.eq("method", f.method);
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.payee) q = q.eq("payee_id", f.payee);
  if (f.days) q = q.gt("created_at", new Date(Date.now() - f.days * 86_400_000).toISOString());
  const { data } = await q.order("created_at", { ascending: false }).limit(5000);
  const all = (data ?? []) as EventRow[];

  const totals = emptyTotals();
  for (const r of all) addTo(totals, r.method, Number(r.amount));

  const page = all.slice(0, limit);
  const ppl = await people(page.flatMap((r) => [r.student_id, r.payee_id, r.reviewed_by]));
  const facs = await facultyNames(page.map((r) => r.faculty_id));
  return { rows: page.map((r) => toTx(r, ppl, facs)), totals, more: all.length > limit };
}

export type TxDetail = Tx & {
  manual: {
    method: string;
    holder: string;
    account: string;
    startedAt: string;
    proofAt: string | null;
    reviewedAt: string | null;
    proofUrl: string | null;
  } | null;
  packCourses: string[];
};

export async function getTransaction(id: string): Promise<TxDetail | null> {
  const db = adminDb();
  const { data } = await db.from("payment_events").select(EVENT_COLS).eq("id", id).maybeSingle();
  const r = data as EventRow | null;
  if (!r) return null;
  const ppl = await people([r.student_id, r.payee_id, r.reviewed_by]);
  const facs = await facultyNames([r.faculty_id]);
  const tx = toTx(r, ppl, facs);

  let manual: TxDetail["manual"] = null;
  if (r.manual_payment_id) {
    const { data: m } = await db
      .from("manual_payments")
      .select("method, payee_holder, payee_account, created_at, proof_submitted_at, reviewed_at, proof_path")
      .eq("id", r.manual_payment_id)
      .maybeSingle();
    const mp = m as {
      method: string; payee_holder: string; payee_account: string; created_at: string;
      proof_submitted_at: string | null; reviewed_at: string | null; proof_path: string | null;
    } | null;
    if (mp) {
      let proofUrl: string | null = null;
      if (mp.proof_path) {
        const { data: s } = await createAdminClient().storage.from("payment-proofs").createSignedUrls([mp.proof_path], 60 * 30);
        proofUrl = s?.[0]?.signedUrl ?? null;
      }
      manual = {
        method: mp.method,
        holder: mp.payee_holder,
        account: mp.payee_account,
        startedAt: mp.created_at,
        proofAt: mp.proof_submitted_at,
        reviewedAt: mp.reviewed_at,
        proofUrl,
      };
    }
  }

  let packCourses: string[] = [];
  if (r.pack_id) {
    const { data: items } = await db.from("course_pack_items").select("course_id").eq("pack_id", r.pack_id);
    const ids = ((items ?? []) as { course_id: string }[]).map((i) => i.course_id);
    if (ids.length) {
      const { data: cs } = await db.from("courses").select("title").in("id", ids);
      packCourses = ((cs ?? []) as { title: string }[]).map((c) => c.title);
    }
  }
  return { ...tx, manual, packCourses };
}

/* ------------------------------- instructors ------------------------------- */

export type InstructorSummary = {
  person: Person;
  status: string | null;
  joinedAt: string | null;
  courses: number;
  publishedCourses: number;
  students: number;
  earnings: Totals;
  hasAccount: boolean;
  waitingPayments: number;
};

export async function listInstructors(): Promise<InstructorSummary[]> {
  const db = adminDb();
  const { data: us } = await db
    .from("users")
    .select("id, full_name, email, phone, role, status, created_at")
    .eq("role", "instructor")
    .order("created_at", { ascending: true });
  const users = (us ?? []) as { id: string; full_name: string | null; email: string | null; phone: string | null; role: string; status: string | null; created_at: string | null }[];
  if (users.length === 0) return [];
  const ids = users.map((u) => u.id);

  const [{ data: cs }, { data: ev }, { data: accs }, { data: waiting }] = await Promise.all([
    db.from("courses").select("id, instructor_id, status").in("instructor_id", ids),
    db.from("payment_events").select("payee_id, method, amount").in("payee_id", ids),
    db.from("staff_payment_accounts").select("user_id, baridimob_rip, ccp_number, ccp_key").in("user_id", ids),
    db.from("manual_payments").select("payee_id").in("payee_id", ids).eq("status", "submitted"),
  ]);
  const courses = (cs ?? []) as { id: string; instructor_id: string; status: string }[];
  const courseIds = courses.map((c) => c.id);
  const studentsByCourse = new Map<string, Set<string>>();
  for (let i = 0; i < courseIds.length; i += 200) {
    const { data: en } = await db.from("enrollments").select("course_id, student_id").in("course_id", courseIds.slice(i, i + 200)).eq("status", "active");
    for (const e of (en ?? []) as { course_id: string; student_id: string }[]) {
      const set = studentsByCourse.get(e.course_id) ?? new Set<string>();
      set.add(e.student_id);
      studentsByCourse.set(e.course_id, set);
    }
  }

  return users.map((u) => {
    const mine = courses.filter((c) => c.instructor_id === u.id);
    const students = new Set<string>();
    for (const c of mine) for (const s of studentsByCourse.get(c.id) ?? []) students.add(s);
    const earnings = emptyTotals();
    for (const e of (ev ?? []) as { payee_id: string; method: EventMethod; amount: number | string }[]) {
      if (e.payee_id === u.id) addTo(earnings, e.method, Number(e.amount));
    }
    const acc = ((accs ?? []) as { user_id: string; baridimob_rip: string | null; ccp_number: string | null; ccp_key: string | null }[]).find((a) => a.user_id === u.id);
    return {
      person: { id: u.id, name: u.full_name?.trim() || u.email || "Instructor", email: u.email, phone: u.phone, role: u.role },
      status: u.status,
      joinedAt: u.created_at,
      courses: mine.length,
      publishedCourses: mine.filter((c) => c.status === "published").length,
      students: students.size,
      earnings,
      hasAccount: !!acc && (!!acc.baridimob_rip || (!!acc.ccp_number && !!acc.ccp_key)),
      waitingPayments: ((waiting ?? []) as { payee_id: string }[]).filter((w) => w.payee_id === u.id).length,
    };
  });
}

export type InstructorCourse = {
  id: string;
  title: string;
  slug: string | null;
  status: string;
  ways: string[];
  students: number;
  earnings: Totals;
};

export type InstructorDetail = InstructorSummary & {
  account: { holder: string; rip: string | null; ccp: string | null } | null;
  courseList: InstructorCourse[];
  packEarnings: Totals;
  recent: Tx[];
};

export async function getInstructor(id: string): Promise<InstructorDetail | null> {
  const all = await listInstructors();
  const base = all.find((i) => i.person.id === id);
  if (!base) return null;
  const db = adminDb();

  const { data: cs } = await db
    .from("courses")
    .select("id, title, slug, status, payment_methods")
    .eq("instructor_id", id)
    .order("title", { ascending: true });
  const courses = (cs ?? []) as { id: string; title: string; slug: string | null; status: string; payment_methods: string[] | null }[];

  const { data: ev } = await db.from("payment_events").select(EVENT_COLS).eq("payee_id", id).order("created_at", { ascending: false }).limit(5000);
  const events = (ev ?? []) as EventRow[];

  const counts = new Map<string, number>();
  if (courses.length) {
    const { data: en } = await db.from("enrollments").select("course_id").in("course_id", courses.map((c) => c.id)).eq("status", "active");
    for (const e of (en ?? []) as { course_id: string }[]) counts.set(e.course_id, (counts.get(e.course_id) ?? 0) + 1);
  }

  const courseList: InstructorCourse[] = courses.map((c) => {
    const t = emptyTotals();
    for (const e of events) if (e.course_id === c.id && e.kind === "course") addTo(t, e.method, Number(e.amount));
    return { id: c.id, title: c.title, slug: c.slug, status: c.status, ways: c.payment_methods ?? [], students: counts.get(c.id) ?? 0, earnings: t };
  });
  const packEarnings = emptyTotals();
  for (const e of events) if (e.kind === "pack") addTo(packEarnings, e.method, Number(e.amount));

  const recentRows = events.slice(0, 20);
  const ppl = await people(recentRows.flatMap((r) => [r.student_id, r.payee_id, r.reviewed_by]));
  const facs = await facultyNames(recentRows.map((r) => r.faculty_id));

  const acc = await getAccount(id);
  const account = acc && methodsOf(acc).length
    ? { holder: acc.holderName, rip: acc.baridimobRip, ccp: acc.ccpNumber && acc.ccpKey ? `${acc.ccpNumber} (key ${acc.ccpKey})` : null }
    : null;

  return { ...base, account, courseList, packEarnings, recent: recentRows.map((r) => toTx(r, ppl, facs)) };
}
