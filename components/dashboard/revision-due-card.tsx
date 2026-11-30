import Link from "next/link";
import { CalendarClock } from "lucide-react";

import { T } from "@/components/i18n/lang-provider";
/** Shown on the dashboard only when flashcards are due for review today. */
export function RevisionDueCard({ due }: { due: number }) {
  if (due <= 0) return null;
  return (
    <div className="hairline mt-7 flex flex-wrap items-center justify-between gap-4 rounded-card border bg-card p-5 shadow-card sm:p-6">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-primary">
          <CalendarClock className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-medium text-ink dark:text-foreground sm:text-lg">
            {due} <T>flashcard</T><T>{due === 1 ? "" : "s"}</T> <T>to revise today</T>
          </h3>
          <p className="text-sm text-qcm-muted dark:text-muted-foreground"><T>Your Revision deck is ready.</T></p>
        </div>
      </div>
      <Link
        href="/dashboard/flashcards/revision"
        className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-medium text-white transition-opacity hover:opacity-90"
      >
        <T>Start revision</T>
      </Link>
    </div>
  );
}
