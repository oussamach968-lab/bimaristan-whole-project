import { CheckCircle2, CircleSlash } from "lucide-react";

import type { NotificationItem } from "@/lib/notification-types";

import { T } from "@/components/i18n/lang-provider";
const REASON: Record<string, string> = {
  wrong_answer: "Wrong answer",
  wrong_explanation: "Wrong explanation",
  typo: "Typo",
  translation: "Translation",
  unclear: "Unclear question",
  other: "Other",
};

/** The admin's reply to a question the student reported, with who replied. */
export function FlagReplyCard({ n }: { n: NotificationItem }) {
  const d = n.data as {
    status?: string;
    question?: string;
    reason?: string;
    your_message?: string | null;
    reply?: string | null;
    by?: string;
    by_role?: string;
  };
  const fixed = d.status === "resolved";
  return (
    <div className="mt-2 rounded-lg border border-qcm-line bg-qcm-softbg/60 p-3 text-sm dark:border-white/10 dark:bg-white/5" data-testid="flag-reply-card">
      {d.question ? (
        <p className="line-clamp-2 text-xs text-qcm-muted dark:text-foreground/60">
          <T>Question: </T><span className="text-foreground">{d.question}</span>
        </p>
      ) : null}
      <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">
        <T>You reported: </T><span className="text-foreground"><T>{REASON[d.reason ?? ""] ?? <T>{"Problem"}</T>}</T></span>
        {d.your_message ? <span className="text-foreground"> — “<T>{d.your_message}</T>”</span> : null}
      </p>
      <p className="mt-2 flex items-start gap-1.5 break-words text-foreground">
        {fixed ? (
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
        ) : (
          <CircleSlash className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden />
        )}
        <span><T>{n.body}</T></span>
      </p>
      <p className="mt-1.5 text-xs font-medium text-qcm-muted dark:text-foreground/60" data-testid="flag-reply-by">
        <T>Reply from </T>{d.by ?? <T>{"the team"}</T>}
        <T>{d.by_role ? ` (${d.by_role})` : ""}</T>
      </p>
    </div>
  );
}
