import { Info } from "lucide-react";

import { T } from "@/components/i18n/lang-provider";
export function HowPoints() {
  return (
    <details className="hairline group rounded-card border bg-card shadow-card">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-foreground">
        <Info className="size-4 text-primary" aria-hidden />
        <T>How points work</T>
        <span className="ml-auto text-xs font-normal text-qcm-muted dark:text-muted-foreground group-open:hidden"><T>Show</T></span>
        <span className="ml-auto hidden text-xs font-normal text-qcm-muted dark:text-muted-foreground group-open:inline"><T>Hide</T></span>
      </summary>
      <ul className="list-disc space-y-1.5 px-9 pb-4 text-sm text-qcm-muted dark:text-muted-foreground">
        <li>
          <strong className="font-medium text-ink dark:text-foreground"><T>1 point</T></strong> <T>for each different
          question you answer </T><strong className="font-medium text-ink dark:text-foreground"><T>fully correct</T></strong>{" "}
          <T>(every right option, no wrong one) during the period.</T>
        </li>
        <li>
          <strong className="font-medium text-ink dark:text-foreground"><T>0.5 point</T></strong>{" "}
          <T>for a question you answer partly correct (some right options ticked, no wrong one).</T>
        </li>
        <li><T>Answering the same question again in the same period gives no extra points: only your best answer to it counts.</T></li>
        <li><T>Wrong or skipped answers give 0 points and never take points away.</T></li>
        <li><T>Only submitted sessions count, and only questions from your own academic year.</T></li>
        <li><T>Months run from the 1st to the last day in Algeria time. The academic year uses the dates set by the admins.</T></li>
        <li><T>Tie? Fewer questions answered (higher accuracy) ranks first, then whoever reached the score earlier.</T></li>
      </ul>
    </details>
  );
}
