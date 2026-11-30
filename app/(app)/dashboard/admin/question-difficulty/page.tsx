import type { Metadata } from "next";
import Link from "next/link";
import { Pencil } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { loadErrorHint } from "@/lib/admin-money-format";

export const metadata: Metadata = { title: "Hard questions — Bimaristan Admin" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const MIN_CHOICES = [10, 20, 50];

type Item = {
  question_id: string;
  question_text: string;
  is_active: boolean | null;
  lesson_id: string | null;
  lesson_title: string | null;
  specialty_id: string | null;
  specialty_title: string | null;
  unit_id: string | null;
  year_id: string | null;
  faculty_id: string | null;
  students: number;
  correct: number;
  pct: number;
};

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

function editLink(q: Item): string | null {
  if (!q.faculty_id || !q.year_id || !q.unit_id || !q.specialty_id || !q.lesson_id) return null;
  return `/dashboard/admin/qcm/faculty/${q.faculty_id}/year/${q.year_id}/unit/${q.unit_id}/specialty/${q.specialty_id}/lesson/${q.lesson_id}`;
}

export default async function QuestionDifficultyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(["super_admin", "admin"]);
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const rawMin = Number(one(sp.min));
  const min = MIN_CHOICES.includes(rawMin) ? rawMin : 20;
  const rawPage = Number(one(sp.page));
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(Math.floor(rawPage), 1000) : 1;

  const supabase = await createClient();
  const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc("admin_hard_questions", {
    p_min_students: min,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  const d = data as { total?: number; items?: Item[] } | null;
  const items = Array.isArray(d?.items) ? d!.items! : [];
  const total = Number(d?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (m: number, p: number) => `/dashboard/admin/question-difficulty?min=${m}&page=${p}`;

  return (
    <DashboardShell title="Hard questions">
      <p className="text-sm text-qcm-muted dark:text-foreground/70">
        Questions sorted from the hardest. Each student counts once per question (their latest answer) and a blank
        answer is not counted as wrong. A very low score can mean the question is badly written or the answer key is
        wrong, so these are the first ones to re-read.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Minimum number of students">
        <span className="text-sm text-qcm-muted dark:text-foreground/70">Show questions answered by at least</span>
        {MIN_CHOICES.map((m) => (
          <Link
            key={m}
            prefetch={false}
            href={href(m, 1)}
            aria-pressed={min === m}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${min === m ? "border-qcm-blue bg-qcm-blue text-white" : "border-qcm-line text-foreground hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"}`}
          >
            {m} students
          </Link>
        ))}
      </div>

      {error ? (
        <p className="mt-6 rounded-xl border border-qcm-danger/30 bg-qcm-danger/10 p-4 text-sm text-qcm-danger">
          Could not load the questions. {loadErrorHint(error.message)}
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-xl border border-qcm-line bg-card p-6 text-center text-sm text-qcm-muted dark:border-white/10">
          No question has been answered by {min} students yet.
        </p>
      ) : (
        <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3" data-testid="hard-questions">
          {items.map((q) => {
            const link = editLink(q);
            const tone =
              q.pct < 40
                ? "bg-qcm-danger/10 text-qcm-danger"
                : q.pct < 70
                  ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "bg-qcm-teal/10 text-qcm-teal";
            return (
              <li key={q.question_id} className="min-w-0 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="min-w-0 flex-1 basis-60 break-words text-sm font-medium text-foreground">
                    {q.question_text.length > 220 ? `${q.question_text.slice(0, 220)}…` : q.question_text}
                  </p>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold tabular-nums ${tone}`}>
                    {q.pct}% right
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-qcm-muted dark:text-foreground/60">
                  <span className="min-w-0 break-words">
                    {[q.specialty_title, q.lesson_title].filter(Boolean).join(" · ") || "—"} · {q.students} students
                    {q.is_active === false ? " · hidden" : ""}
                  </span>
                  {link ? (
                    <Link href={link} prefetch={false} className="inline-flex shrink-0 items-center gap-1 font-medium text-qcm-blue hover:underline">
                      <Pencil className="size-3.5" aria-hidden /> Open to edit
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 ? (
        <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Pages">
          {page > 1 ? (
            <Link prefetch={false} href={href(min, page - 1)} className="font-medium text-qcm-blue hover:underline">← Previous</Link>
          ) : <span />}
          <span className="text-qcm-muted dark:text-foreground/60">Page {page} of {pages}</span>
          {page < pages ? (
            <Link prefetch={false} href={href(min, page + 1)} className="font-medium text-qcm-blue hover:underline">Next →</Link>
          ) : <span />}
        </nav>
      ) : null}
    </DashboardShell>
  );
}
