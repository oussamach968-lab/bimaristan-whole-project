import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenText, CheckCircle2, GraduationCap, Library, ListPlus, Megaphone } from "lucide-react";

import { CalcHeader } from "@/components/exam-calc/calc-header";
import { T } from "@/components/i18n/lang-provider";
import { changelogPosts, changelogWeeks, type WeekLine } from "@/lib/changelog";

export const revalidate = 1800;
export const metadata: Metadata = {
  title: "What's new — Bimaristan",
  description: "New MCQs, corrections, ebooks and courses added to Bimaristan every week.",
};

const ICON: Record<WeekLine["kind"], typeof ListPlus> = { questions: ListPlus, fixes: CheckCircle2, ebooks: BookOpenText, courses: GraduationCap, packs: Library };
const TONE: Record<WeekLine["kind"], string> = {
  questions: "bg-qcm-blue/10 text-qcm-blue",
  fixes: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  ebooks: "bg-amber-700/10 text-amber-800 dark:text-amber-300",
  courses: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  packs: "bg-amber-700/10 text-amber-800 dark:text-amber-300",
};
const LABEL: Record<WeekLine["kind"], [string, string]> = {
  questions: ["new MCQ", "new MCQs"],
  fixes: ["question corrected", "questions corrected"],
  ebooks: ["new ebook", "new ebooks"],
  courses: ["new course", "new courses"],
  packs: ["new ebook pack", "new ebook packs"],
};
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("fr-DZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Algiers" });

export default async function ChangelogPage() {
  const [weeks, posts] = await Promise.all([changelogWeeks().catch(() => []), changelogPosts().catch(() => [])]);
  // one timeline: weeks (by their Monday) and posts (by their date), newest first
  type Entry = { kind: "week"; date: string; week: (typeof weeks)[number] } | { kind: "post"; date: string; post: (typeof posts)[number] };
  const entries: Entry[] = [
    ...weeks.map((w) => ({ kind: "week" as const, date: `${w.start}T23:59:00Z`, week: w })),
    ...posts.map((p) => ({ kind: "post" as const, date: p.publishedAt, post: p })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <>
      <CalcHeader showAd={false} />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6" data-testid="changelog">
        <p className="text-sm font-semibold uppercase tracking-wide text-qcm-blue"><T>Changelog</T></p>
        <h1 className="mt-1 text-3xl font-extrabold text-foreground sm:text-4xl"><T>What's new on Bimaristan</T></h1>
        <p className="mt-2 text-qcm-muted"><T>New questions, corrections, ebooks and courses, week after week.</T></p>
        {entries.length === 0 ? (
          <p className="mt-10 rounded-xl border border-dashed border-qcm-line p-8 text-center text-qcm-muted dark:border-white/15"><T>Nothing new in the last weeks yet.</T></p>
        ) : (
          <ol className="relative mt-10 border-l-2 border-qcm-line pl-6 dark:border-white/10">
            {entries.map((e) =>
              e.kind === "post" ? (
                <li key={`p-${e.post.id}`} className="mb-8" data-testid="changelog-post">
                  <span className="absolute -left-[11px] mt-1 flex size-5 items-center justify-center rounded-full bg-qcm-blue text-white"><Megaphone className="size-3" aria-hidden /></span>
                  <p className="text-xs font-semibold uppercase tracking-wide text-qcm-muted">{fmtDay(e.post.publishedAt)}</p>
                  <div className="mt-1 rounded-xl border border-qcm-blue/30 bg-qcm-blue/5 p-5">
                    <h2 className="text-lg font-bold text-foreground">{e.post.title}</h2>
                    {e.post.body && <p className="mt-2 whitespace-pre-line text-sm text-foreground/80">{e.post.body}</p>}
                  </div>
                </li>
              ) : (
                <li key={`w-${e.week.start}`} className="mb-8" data-testid="changelog-week">
                  <span className="absolute -left-[7px] mt-1.5 size-3 rounded-full border-2 border-background bg-qcm-line dark:bg-white/30" />
                  <p className="text-xs font-semibold uppercase tracking-wide text-qcm-muted"><T>Week of</T> {fmtDay(`${e.week.start}T12:00:00Z`)}</p>
                  <ul className="mt-2 grid gap-2">
                    {e.week.lines.map((l) => {
                      const Icon = ICON[l.kind];
                      return (
                        <li key={l.kind} className="flex items-start gap-3 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid={`changelog-${l.kind}`}>
                          <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${TONE[l.kind]}`}><Icon className="size-5" aria-hidden /></span>
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground">+{l.count.toLocaleString("en-US")} <T>{LABEL[l.kind][l.count === 1 ? 0 : 1]}</T></p>
                            {l.detail.length > 0 && (
                              <p className="mt-0.5 text-sm text-qcm-muted">
                                {l.kind === "questions"
                                  ? l.detail.map((d, i) => {
                                      const [m, n] = d.split("|");
                                      return <span key={m}>{i > 0 ? " · " : ""}+{n} <T>in</T> {m}</span>;
                                    })
                                  : l.detail.slice(0, 6).join(" · ")}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              )
            )}
          </ol>
        )}
        <p className="mt-6 text-center text-xs text-qcm-muted"><T>The weekly lines are counted automatically for the last 8 weeks.</T></p>
        <div className="mt-8 text-center">
          <Link href="/dashboard" className="inline-block rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white"><T>Go to my dashboard</T></Link>
        </div>
      </main>
    </>
  );
}
