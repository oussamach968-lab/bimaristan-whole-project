"use client";

import { useState, useTransition } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";

import { setBookmark } from "@/app/(app)/dashboard/bookmarks/actions";
import { T, useT } from "@/components/i18n/lang-provider";

/** Save a question to "My bookmarks" (works on its own, or controlled by the session). */
export function BookmarkButton({
  questionId,
  on,
  onChange,
  className = "",
  compact = false,
}: {
  questionId: string;
  on: boolean;
  onChange?: (on: boolean) => void;
  className?: string;
  compact?: boolean;
}) {
  const tUi = useT();
  const [local, setLocal] = useState(on);
  const [pending, start] = useTransition();
  const value = onChange ? on : local;
  function toggle() {
    const next = !value;
    if (onChange) onChange(next);
    else setLocal(next);
    start(async () => {
      const r = await setBookmark(questionId, next);
      if (!r.ok) {
        if (onChange) onChange(!next);
        else setLocal(!next);
      }
    });
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={value}
      disabled={pending && false}
      title={value ? tUi("Remove from my bookmarks (K)") : tUi("Bookmark this question (K)")}
      data-testid="bookmark-btn"
      data-on={value ? "1" : "0"}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
        value ? "border-amber-400 bg-amber-400/15 text-amber-800 dark:text-amber-300" : "border-qcm-line text-qcm-muted hover:border-amber-400 hover:text-amber-700 dark:border-white/15"
      } ${className}`}
    >
      {value ? <BookmarkCheck className="size-4" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
      {!compact && (value ? <T>Bookmarked</T> : <T>Bookmark</T>)}
    </button>
  );
}
