import { createAdminClient } from "@/lib/supabase/server";
import { PAYMENT_COLUMNS, adminDb, expireOverdue, myFacultyIds, type PaymentRow } from "@/lib/manual-payments";

export type ReviewItem = PaymentRow & {
  studentName: string;
  studentPhone: string | null;
  facultyName: string | null;
  reviewerName: string | null;
  payeeName: string | null;
  proofUrl: string | null;
};

type Me = { id: string; role: string };

/** The payments one person is allowed to see (see canReviewPayment for the rules). */
async function visibleRows(me: Me, statuses: string[], limit: number): Promise<PaymentRow[]> {
  const db = adminDb();
  const base = () => db.from("manual_payments").select(PAYMENT_COLUMNS).in("status", statuses).order("created_at", { ascending: false }).limit(limit);
  if (me.role === "super_admin") {
    const { data } = await base();
    return (data ?? []) as PaymentRow[];
  }
  const out = new Map<string, PaymentRow>();
  const { data: own } = await base().eq("payee_id", me.id);
  for (const r of (own ?? []) as PaymentRow[]) out.set(r.id, r);
  if (me.role === "admin") {
    const faculties = await myFacultyIds(me.id);
    if (faculties.length > 0) {
      const { data: fac } = await base().eq("kind", "subscription").in("faculty_id", faculties);
      for (const r of (fac ?? []) as PaymentRow[]) out.set(r.id, r);
    }
  }
  return Array.from(out.values()).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, limit);
}

export async function countWaiting(me: Me): Promise<number> {
  return (await visibleRows(me, ["submitted"], 200)).length;
}

export async function loadReview(me: Me): Promise<{ waiting: ReviewItem[]; history: ReviewItem[] }> {
  await expireOverdue();
  const [waitingRows, historyRows] = await Promise.all([
    visibleRows(me, ["submitted"], 100),
    visibleRows(me, ["approved", "rejected"], 60),
  ]);
  const rows = [...waitingRows, ...historyRows];
  const db = adminDb();

  const userIds = Array.from(new Set(rows.flatMap((r) => [r.student_id, r.reviewed_by, r.payee_id]).filter((x): x is string => !!x)));
  const facIds = Array.from(new Set(rows.map((r) => r.faculty_id).filter((x): x is string => !!x)));
  const [{ data: us }, { data: fs }] = await Promise.all([
    userIds.length ? db.from("users").select("id, full_name, email, phone").in("id", userIds) : Promise.resolve({ data: [] }),
    facIds.length ? db.from("qcm_faculties").select("id, name").in("id", facIds) : Promise.resolve({ data: [] }),
  ]);
  const users = new Map(((us ?? []) as { id: string; full_name: string | null; email: string | null; phone: string | null }[]).map((u) => [u.id, u]));
  const faculties = new Map(((fs ?? []) as { id: string; name: string }[]).map((f) => [f.id, f.name]));

  const paths = rows.map((r) => r.proof_path).filter((x): x is string => !!x);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await createAdminClient().storage.from("payment-proofs").createSignedUrls(paths, 60 * 30);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }

  const name = (id: string | null) => {
    const u = id ? users.get(id) : undefined;
    return u ? u.full_name || u.email || "—" : null;
  };
  const decorate = (r: PaymentRow): ReviewItem => ({
    ...r,
    studentName: name(r.student_id) ?? "Student",
    studentPhone: users.get(r.student_id)?.phone ?? null,
    facultyName: r.faculty_id ? faculties.get(r.faculty_id) ?? null : null,
    reviewerName: name(r.reviewed_by),
    payeeName: name(r.payee_id),
    proofUrl: r.proof_path ? signed.get(r.proof_path) ?? null : null,
  });
  return { waiting: waitingRows.map(decorate), history: historyRows.map(decorate) };
}
