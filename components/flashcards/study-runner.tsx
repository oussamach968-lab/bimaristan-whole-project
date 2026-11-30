"use client";

import { RichText } from "@/components/shared/rich-text";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, RotateCcw } from "lucide-react";

import { finishStudy, rateCard } from "@/app/(app)/dashboard/flashcards/actions";
import { LEVELS, LEVEL_DAYS, LEVEL_LABEL, type FlashLevel, type StudyCard } from "@/lib/flashcard-types";
import { cn } from "@/lib/utils";
import { btn, btnGhost, levelTone } from "./styles";

import { T } from "@/components/i18n/lang-provider";
const KEY_TO_LEVEL: Record<string, FlashLevel> = { "1": "hard", "2": "medium", "3": "easy" };

export function StudyRunner({
  cards: initialCards,
  backHref,
  backLabel,
  showDeck = false,
  moreWaiting = false,
}: {
  cards: StudyCard[];
  backHref: string;
  backLabel: string;
  /** Revision deck: show which deck each card comes from. */
  showDeck?: boolean;
  /** More cards are due than were loaded for this round. */
  moreWaiting?: boolean;
}) {
  // Snapshot of the queue taken once: the page may re-render with a shorter list
  // as cards get rated, which must not move the student to another card.
  const [cards] = useState(initialCards);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tally, setTally] = useState<Record<FlashLevel, number>>({ hard: 0, medium: 0, easy: 0 });
  const busyRef = useRef(false);

  const total = cards.length;
  const done = index >= total;
  const card = cards[index];

  const rate = useCallback(
    async (level: FlashLevel) => {
      if (!card || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setError(null);
      const res = await rateCard(card.id, level, true);
      busyRef.current = false;
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setTally((t) => ({ ...t, [level]: t[level] + 1 }));
      setFlipped(false);
      setIndex((i) => i + 1);
    },
    [card]
  );

  // Refresh the deck counts and the dashboard box once, when the session ends.
  useEffect(() => {
    if (done && total > 0) void finishStudy();
  }, [done, total]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === " " || e.key === "Enter") {
        if (done) return;
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped && KEY_TO_LEVEL[e.key]) {
        e.preventDefault();
        void rate(KEY_TO_LEVEL[e.key]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, done, rate]);

  if (total === 0) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15">
        <CheckCircle2 className="mx-auto size-10 text-qcm-teal" aria-hidden />
        <h2 className="mt-4 text-xl font-semibold text-foreground"><T>Nothing to review right now</T></h2>
        <p className="mt-2 text-qcm-muted dark:text-foreground/70"><T>Cards come back here when their review date arrives.</T></p>
        <Link href={backHref} className={`${btn} mt-6`}>
          <T>{backLabel}</T>
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-card p-10 text-center dark:border-white/10">
        <CheckCircle2 className="mx-auto size-10 text-qcm-teal" aria-hidden />
        <h2 className="mt-4 text-xl font-semibold text-foreground"><T>Session complete</T></h2>
        <p className="mt-2 text-qcm-muted dark:text-foreground/70">
          <T>You reviewed </T>{total} <T>card</T><T>{total === 1 ? "" : "s"}</T>.
        </p>
        <ul className="mt-5 grid grid-cols-3 gap-2 text-sm">
          {LEVELS.map((l) => (
            <li key={l} className={cn("rounded-lg border px-2 py-3", levelTone[l])}>
              <p className="text-lg font-semibold">{tally[l]}</p>
              <p className="text-xs">
                <T>{LEVEL_LABEL[l]}</T> · {LEVEL_DAYS[l]}d
              </p>
            </li>
          ))}
        </ul>
        {moreWaiting ? (
          <p className="mt-4 text-sm text-qcm-muted dark:text-foreground/70"><T>More cards are due. Start another round to continue.</T></p>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href={backHref} className={btn}>
            <T>{backLabel}</T>
          </Link>
          {moreWaiting ? (
            <button type="button" className={btnGhost} onClick={() => window.location.reload()}>
              <RotateCcw className="size-4" aria-hidden /> <T>Next round</T>
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center justify-between gap-3 text-sm text-qcm-muted dark:text-foreground/60">
        <span>
          <T>Card </T>{index + 1} <T>of </T>{total}
        </span>
        {showDeck && card.deckTitle ? <span className="min-w-0 truncate"><T>{card.deckTitle}</T></span> : null}
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10" aria-hidden>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(index / total) * 100}%` }} />
      </div>

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? "Hide the answer" : "Show the answer"}
        className="flex min-h-[280px] w-full flex-col rounded-2xl border border-qcm-line bg-card p-6 text-left transition-colors hover:border-qcm-blue/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/10 sm:p-8"
      >
        <span className={cn("text-xs font-semibold uppercase tracking-wide", flipped ? "text-qcm-teal" : "text-qcm-blue")}>
          {flipped ? <T>{"Answer"}</T> : <T>{"Question"}</T>}
        </span>
        <RichText as="span" value={flipped ? card.back : card.front} className="mt-4 block text-xl font-semibold text-foreground" />
        {!flipped ? (
          <span className="mt-auto pt-6 text-sm text-qcm-muted dark:text-foreground/50"><T>Think, then tap (or press Space) to see the answer</T></span>
        ) : (
          <RichText as="span" value={card.front} className="mt-6 block border-t border-black/10 pt-4 text-sm text-qcm-muted dark:border-white/10 dark:text-foreground/60" />
        )}
      </button>

      {error ? (
        <p role="alert" className="mt-4 rounded-btn border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-400/40 dark:bg-red-500/10 dark:text-red-200">
          <T>{error}</T>
        </p>
      ) : null}

      <div className="mt-5 min-h-[88px]">
        {flipped ? (
          <>
            <p className="mb-2 text-center text-sm text-qcm-muted dark:text-foreground/60"><T>How well did you know it?</T></p>
            <div className="grid grid-cols-3 gap-3">
              {LEVELS.map((l, i) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => void rate(l)}
                  disabled={busy}
                  className={cn(
                    "flex flex-col items-center rounded-xl border px-2 py-3 text-sm font-semibold transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50",
                    levelTone[l]
                  )}
                >
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <span><T>{LEVEL_LABEL[l]}</T></span>}
                  <span className="mt-0.5 text-xs font-normal">
                    <T>back in </T>{LEVEL_DAYS[l]} <T>day</T><T>{LEVEL_DAYS[l] === 1 ? "" : "s"}</T>
                  </span>
                  <span className="mt-0.5 hidden text-[10px] font-normal opacity-70 sm:block"><T>key </T>{i + 1}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="flex justify-center">
            <button type="button" className={btnGhost} onClick={() => setFlipped(true)}>
              <T>Show answer</T>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
