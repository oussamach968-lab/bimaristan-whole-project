import type { Metadata } from "next";
import Link from "next/link";
import { Pencil } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { loadErrorHint } from "@/lib/admin-money-format";
import { FLAG_REASON_SHORT, editLinkFor, type FlagStatus } from "@/lib/question-flag-types";
import { getFlaggedQuestions } from "@/lib/question-flags";
import { ResolveForm } from "./resolve-form";

export const metadata: Metadata = { title: "Question reports — Bimaristan Admin" };

const PAGE_SIZE = 25;
const TABS: { value: FlagStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "resolved", label: "Fixed" },
  { value: "dismissed", label: "No problem found" },
];

function fmt(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Algiers" });
}

export default async function AdminFlagsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireRole(["super_admin", "admin", "mod"]);
  const sp = await searchParams;
  const rawStatus = Array.isArray(sp.status) ? sp.status[0] : sp.status;
  const status: FlagStatus = rawStatus === "resolved" || rawStatus === "dismissed" ? rawStatus : "open";
  const rawPage = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(Math.floor(rawPage), 1000) : 1;

  const res = await getFlaggedQuestions(status, PAGE_SIZE, (page - 1) * PAGE_SIZE);

  return (
    <DashboardShell title="Question reports">
      <p className="text-sm text-qcm-muted dark:text-foreground/70">
        Students flag questions that look wrong. Open the question, fix it, then mark the reports as fixed.
        {me.role !== "super_admin" ? " You see the reports of the faculties you look after." : ""}
      </p>

      <div role="tablist" aria-label="Report status" className="mt-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.value}
            prefetch={false}
            href={t.value === "open" ? "/dashboard/admin/flags" : `/dashboard/admin/flags?status=${t.value}`}
            role="tab"
            aria-selected={status === t.value}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium ${status === t.value ? "border-qcm-blue bg-qcm-blue text-white" : "border-qcm-line text-foreground hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {!res.ok ? (
        <p className="mt-6 text-sm font-medium text-destructive" role="alert">
          Could not load the reports. Please try again.
          <span className="mt-1 block font-normal text-qcm-muted dark:text-foreground/60" data-testid="load-error">
            {/not_authorized|42501/.test(res.error) ? "You do not have access." : loadErrorHint(res.error).replace("0044_admin_students_revenue.sql", "0047_question_flags.sql")}
          </span>
        </p>
      ) : res.items.length === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-foreground/60" data-testid="flags-empty">
          {status === "open" ? "No open reports. Nice!" : "Nothing here yet."}
        </p>
      ) : (
        <>
          <p className="mt-5 text-sm text-qcm-muted dark:text-foreground/60" data-testid="flags-total">
            {res.total} question{res.total === 1 ? "" : "s"}
          </p>
          <ul className="mt-3 space-y-4">
            {res.items.map((q) => {
              const edit = editLinkFor(q);
              return (
                <li key={q.question_id} className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10 sm:p-5" data-testid="flag-item" data-qid={q.question_id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-qcm-muted dark:text-foreground/60">
                        {[q.specialty_title, q.lesson_title].filter(Boolean).join(" › ") || "Question"}
                        {q.is_active === false ? " · pending review" : ""}
                      </p>
                      <p className="mt-1 text-base font-medium text-foreground">{q.question_text}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300" data-testid="flag-count">
                          {q.report_count} report{q.report_count === 1 ? "" : "s"}
                        </span>
                        {Object.entries(q.reasons ?? {}).map(([r, n]) => (
                          <span key={r} className="rounded-full bg-black/5 px-2 py-0.5 text-xs text-foreground dark:bg-white/10">
                            {FLAG_REASON_SHORT[r] ?? r} · {n}
                          </span>
                        ))}
                      </div>
                    </div>
                    {edit ? (
                      <Link
                        prefetch={false}
                        href={edit}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-qcm-blue px-3 py-2 text-sm font-semibold text-white hover:bg-qcm-blue/90"
                        data-testid="flag-edit-link"
                      >
                        <Pencil className="size-4" aria-hidden /> Open &amp; edit
                      </Link>
                    ) : null}
                  </div>

                  <ul className="mt-3 space-y-2">
                    {q.reports.map((r) => (
                      <li key={r.id} className="rounded-lg bg-black/[0.03] p-3 text-sm dark:bg-white/5">
                        <p className="text-xs text-qcm-muted dark:text-foreground/60">
                          <span className="font-semibold text-foreground">{r.reporter}</span> · {fmt(r.created_at)} · {FLAG_REASON_SHORT[r.reason] ?? r.reason}
                        </p>
                        {r.message ? <p className="mt-1 whitespace-pre-wrap break-words text-foreground">{r.message}</p> : null}
                        {r.resolution_note ? <p className="mt-1 text-xs italic text-qcm-muted dark:text-foreground/60">Note: {r.resolution_note}</p> : null}
                      </li>
                    ))}
                    {q.report_count > q.reports.length ? (
                      <li className="text-xs text-qcm-muted dark:text-foreground/60">…and {q.report_count - q.reports.length} older report(s)</li>
                    ) : null}
                  </ul>

                  {status === "open" ? <ResolveForm questionId={q.question_id} /> : null}
                </li>
              );
            })}
          </ul>

          {res.total > PAGE_SIZE ? (
            <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Pages">
              {page > 1 ? (
                <Link prefetch={false} className="rounded-lg border border-qcm-line px-4 py-2 dark:border-white/15" href={`/dashboard/admin/flags?status=${status}&page=${page - 1}`}>
                  Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-qcm-muted dark:text-foreground/60">
                Page {page} of {Math.ceil(res.total / PAGE_SIZE)}
              </span>
              {page * PAGE_SIZE < res.total ? (
                <Link prefetch={false} className="rounded-lg border border-qcm-line px-4 py-2 dark:border-white/15" href={`/dashboard/admin/flags?status=${status}&page=${page + 1}`}>
                  Next
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </>
      )}
    </DashboardShell>
  );
}
