import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { B2B_PRICES, dzd } from "@/lib/b2b";
import { DaysEditor, type AdminDay } from "./days-editor";

export const metadata: Metadata = { title: "Ad days — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function AdDaysPage() {
  await requireRole(["super_admin", "admin"]);
  const db = adminDb();
  const from = new Date(Date.now() - 31 * 864e5).toISOString().slice(0, 10);
  const [{ data: days }, { data: holds }] = await Promise.all([
    db.from("promo_days").select("day, is_exam").gte("day", from),
    db.from("promo_day_holds").select("day, request_id").gte("day", from),
  ]);
  const holdRows = (holds ?? []) as { day: string; request_id: string }[];
  const ids = Array.from(new Set(holdRows.map((h) => h.request_id)));
  const { data: reqs } = ids.length ? await db.from("b2b_requests").select("id, full_name, status").in("id", ids) : { data: [] };
  const reqBy = new Map(((reqs ?? []) as { id: string; full_name: string; status: string }[]).map((r) => [r.id, r]));
  const holdBy = new Map(holdRows.map((h) => [String(h.day).slice(0, 10), h.request_id]));
  const list: AdminDay[] = ((days ?? []) as { day: string; is_exam: boolean }[]).map((d) => {
    const day = String(d.day).slice(0, 10);
    const rid = holdBy.get(day);
    const req = rid ? reqBy.get(rid) : undefined;
    return { day, exam: !!d.is_exam, requestId: rid ?? null, who: req?.full_name ?? null, status: req?.status ?? null };
  });
  return (
    <DashboardShell title="Ad days" subtitle="Days businesses can book on the “For businesses” page">
      <Link href="/dashboard/admin/b2b" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← Business requests</Link>
      <p className="mb-4 max-w-3xl text-sm text-qcm-muted">
        Tap a day to open it ({dzd(B2B_PRICES.promote.day)}), tap again to make it an exam day ({dzd(B2B_PRICES.promote.examDay)}), and once more to close it.
        Days held by a request (pending) or taken (accepted / paid) show the advertiser and can&apos;t be changed; refusing the request frees them.
      </p>
      <DaysEditor days={list} />
    </DashboardShell>
  );
}
