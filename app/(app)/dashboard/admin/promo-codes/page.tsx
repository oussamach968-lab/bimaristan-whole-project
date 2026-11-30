import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb, formatDZ } from "@/lib/manual-payments";
import { PROMO_COLS, promoLabel, type PromoRow } from "@/lib/promo-codes";
import { DURATION_LABEL, type PlanDuration } from "@/lib/subscription-types";
import { CreatePromoForm, PromoRowActions } from "./promo-ui";

export const metadata: Metadata = { title: "Promo codes — Bimaristan Admin" };
export const dynamic = "force-dynamic";

type Use = { promo_code_id: string; student_id: string; status: string; title: string | null; method: string; original_amount: number | string; discount: number | string; final_amount: number | string; created_at: string };

function dateAlg(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(new Date(iso).getTime() + 3_600_000);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`;
}

export default async function PromoCodesPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  await requireRole(["super_admin"]);
  const { code: openCode } = await searchParams;
  const db = adminDb();
  const [{ data: codes }, { data: uses }, { data: courses }, { data: packs }, { data: plans }, { data: years }, { data: books }] = await Promise.all([
    db.from("promo_codes").select(PROMO_COLS).is("owner_id", null).order("created_at", { ascending: false }),
    db.from("promo_redemptions").select("promo_code_id, student_id, status, title, method, original_amount, discount, final_amount, created_at").neq("status", "cancelled").order("created_at", { ascending: false }),
    db.from("courses").select("id, title").eq("status", "published").order("title", { ascending: true }),
    db.from("course_packs").select("id, title").order("title", { ascending: true }),
    db.from("qcm_plans").select("id, duration, price, year_id, faculty_id").eq("is_active", true),
    db.from("qcm_years").select("id, label, faculty_id"),
    db.from("books").select("id, title").eq("status", "published").order("title", { ascending: true }),
  ]);
  const list = (codes ?? []) as PromoRow[];
  const allUses = (uses ?? []) as Use[];
  const yearLabel = new Map(((years ?? []) as { id: string; label: string }[]).map((y) => [y.id, y.label]));
  const planOptions = ((plans ?? []) as { id: string; duration: PlanDuration; price: number | string; year_id: string }[]).map((p) => ({
    id: p.id,
    title: `${yearLabel.get(p.year_id) ?? "Year"} · ${DURATION_LABEL[p.duration] ?? p.duration} · ${formatDZ(p.price)}`,
  }));

  const studentIds = [...new Set(allUses.map((u) => u.student_id))].slice(0, 500);
  const names = new Map<string, string>();
  if (studentIds.length) {
    const { data: us } = await db.from("users").select("id, full_name, email").in("id", studentIds);
    for (const u of (us ?? []) as { id: string; full_name: string | null; email: string | null }[]) names.set(u.id, u.full_name?.trim() || u.email || "Student");
  }

  return (
    <DashboardShell title="Promo codes" subtitle="Discounts for courses, packs, ebooks and MCQ subscriptions">
      <div className="mx-auto max-w-5xl space-y-6">
        <CreatePromoForm
          courses={(courses ?? []) as { id: string; title: string }[]}
          packs={(packs ?? []) as { id: string; title: string }[]}
          plans={planOptions}
          books={(books ?? []) as { id: string; title: string }[]}
        />

        {list.length === 0 ? (
          <p className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
            No promo code yet. Create your first one above.
          </p>
        ) : (
          <ul className="space-y-3" data-testid="promo-list">
            {list.map((p) => {
              const mine = allUses.filter((u) => u.promo_code_id === p.id);
              const used = mine.filter((u) => u.status === "used");
              const pending = mine.filter((u) => u.status === "pending");
              const revenue = used.reduce((s, u) => s + Number(u.final_amount), 0);
              const given = used.reduce((s, u) => s + Number(u.discount), 0);
              const expired = p.expires_at && new Date(p.expires_at) <= new Date();
              const full = p.max_uses !== null && used.length >= p.max_uses;
              const state = !p.active ? "Off" : expired ? "Expired" : full ? "Used up" : "Active";
              const where = [
                p.applies_to.includes("course") ? (p.course_ids?.length ? `${p.course_ids.length} course${p.course_ids.length === 1 ? "" : "s"}` : "all courses") : null,
                p.applies_to.includes("pack") ? (p.pack_ids?.length ? `${p.pack_ids.length} pack${p.pack_ids.length === 1 ? "" : "s"}` : "all packs") : null,
                p.applies_to.includes("subscription") ? (p.plan_ids?.length ? `${p.plan_ids.length} plan${p.plan_ids.length === 1 ? "" : "s"}` : "all subscriptions") : null,
                p.applies_to.includes("book") ? (p.book_ids?.length ? `${p.book_ids.length} ebook${p.book_ids.length === 1 ? "" : "s"}` : "all ebooks") : null,
              ].filter(Boolean);
              return (
                <li key={p.id} className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="promo-row">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-lg font-bold text-foreground" data-testid="promo-code">{p.code}</span>
                        <span className="rounded-full bg-qcm-blue/10 px-2 py-0.5 text-xs font-semibold text-qcm-blue">{promoLabel(p)}</span>
                        <span
                          data-testid="promo-state"
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${state === "Active" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200" : "bg-black/5 text-foreground dark:bg-white/10"}`}
                        >
                          {state}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">
                        On {where.join(", ")} · {p.starts_at ? `from ${dateAlg(p.starts_at)} ` : ""}
                        {p.expires_at ? `until ${dateAlg(p.expires_at)}` : "no end date"} · {p.max_uses ? `${p.max_uses} uses max` : "no use limit"}
                        {p.once_per_student ? " · once per student" : ""}
                      </p>
                      {p.note ? <p className="mt-1 text-xs italic text-qcm-muted dark:text-muted-foreground">{p.note}</p> : null}
                    </div>
                    <PromoRowActions id={p.id} active={p.active} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4" data-testid="promo-stats">
                    <div className="rounded-lg bg-black/[0.03] px-3 py-2 dark:bg-white/5"><p className="text-xs text-qcm-muted dark:text-muted-foreground">Used</p><p className="font-bold text-foreground" data-testid="promo-used">{used.length}{p.max_uses ? ` / ${p.max_uses}` : ""}</p></div>
                    <div className="rounded-lg bg-black/[0.03] px-3 py-2 dark:bg-white/5"><p className="text-xs text-qcm-muted dark:text-muted-foreground">Waiting for payment</p><p className="font-bold text-foreground">{pending.length}</p></div>
                    <div className="rounded-lg bg-black/[0.03] px-3 py-2 dark:bg-white/5"><p className="text-xs text-qcm-muted dark:text-muted-foreground">Paid with it</p><p className="font-bold text-foreground" data-testid="promo-revenue">{formatDZ(revenue)}</p></div>
                    <div className="rounded-lg bg-black/[0.03] px-3 py-2 dark:bg-white/5"><p className="text-xs text-qcm-muted dark:text-muted-foreground">Discount given</p><p className="font-bold text-foreground">{formatDZ(given)}</p></div>
                  </div>
                  {mine.length > 0 && (
                    <details className="mt-3" open={openCode === p.code}>
                      <summary className="cursor-pointer text-sm font-semibold text-qcm-blue">Who used it ({mine.length})</summary>
                      <ul className="mt-2 divide-y divide-qcm-line text-sm dark:divide-white/10">
                        {mine.slice(0, 100).map((u, i) => (
                          <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
                            <span className="min-w-0">
                              <span className="font-medium text-foreground">{names.get(u.student_id) ?? "Student"}</span>
                              <span className="text-qcm-muted dark:text-muted-foreground"> · {u.title ?? ""} · {u.method}</span>
                            </span>
                            <span className="text-xs text-qcm-muted dark:text-muted-foreground">
                              {formatDZ(u.final_amount)} instead of {formatDZ(u.original_amount)} · {dateAlg(u.created_at)}
                              {u.status === "pending" ? " · waiting" : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}
