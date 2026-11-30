"use client";

import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";

import { cn } from "@/lib/utils";
import type { Flashcard } from "@/lib/flashcards-loader";

import { T } from "@/components/i18n/lang-provider";
const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

export function FlashcardDeck({ cards }: { cards: Flashcard[] }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const card = cards[index];
  const total = cards.length;

  function go(delta: number) {
    setFlipped(false);
    setIndex((i) => Math.min(total - 1, Math.max(0, i + delta)));
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between text-sm text-qcm-muted dark:text-foreground/60">
        <span>
          <T>Card </T>{index + 1} <T>of </T>{total}
        </span>
        <span><T>Tap the card to </T>{flipped ? <T>{"hide"}</T> : <T>{"reveal"}</T>} <T>the answer</T></span>
      </div>

      {/* Card */}
      <button
        onClick={() => setFlipped((f) => !f)}
        className="flex min-h-[320px] w-full flex-col rounded-2xl border border-qcm-line bg-card p-8 text-left transition-colors hover:border-qcm-blue/40 dark:border-white/10"
      >
        {!flipped ? (
          <div className="flex flex-1 flex-col">
            <span className="text-xs font-semibold uppercase tracking-wide text-qcm-blue">
              <T>Question</T>
            </span>
            <p className="mt-4 text-xl font-semibold text-foreground"><T>{card.prompt}</T></p>
            <span className="mt-auto pt-6 text-sm text-qcm-muted dark:text-foreground/50">
              <T>Think, then tap to see the answer →</T>
            </span>
          </div>
        ) : (
          <div className="flex flex-1 flex-col">
            <span className="text-xs font-semibold uppercase tracking-wide text-qcm-teal">
              <T>Answer</T>
            </span>
            <ul className="mt-4 space-y-2">
              {card.options.map((o, i) => (
                <li
                  key={i}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm",
                    o.isCorrect
                      ? "border-qcm-teal/40 bg-qcm-teal/10 font-medium text-foreground"
                      : "border-qcm-line text-qcm-muted dark:border-white/15 dark:text-muted-foreground"
                  )}
                >
                  <span className="font-semibold">{LETTERS[i]}.</span>
                  <span className="flex-1">{o.text}</span>
                  {o.isCorrect && <Check className="size-4 text-qcm-teal" />}
                </li>
              ))}
            </ul>
            {card.explanation && (
              <p className="mt-4 rounded-lg bg-qcm-tintbg p-3 text-sm text-foreground dark:bg-tint">
                <span className="font-semibold"><T>Why: </T></span>
                {card.explanation}
              </p>
            )}
          </div>
        )}
      </button>

      {/* Controls */}
      <div className="mt-6 flex items-center justify-between">
        <button
          onClick={() => go(-1)}
          disabled={index === 0}
          className="inline-flex items-center gap-1 rounded-lg border border-qcm-line px-4 py-2 text-sm font-medium text-foreground disabled:opacity-40 dark:border-white/15"
        >
          <ChevronLeft className="size-4" /> <T>Previous</T>
        </button>

        <button
          onClick={() => setFlipped((f) => !f)}
          className="inline-flex items-center gap-1 text-sm font-medium text-qcm-blue"
        >
          <RotateCcw className="size-4" /> <T>Flip</T>
        </button>

        <button
          onClick={() => go(1)}
          disabled={index === total - 1}
          className="inline-flex items-center gap-1 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-medium text-white hover:bg-qcm-blue/90 disabled:opacity-40"
        >
          <T>Next </T><ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}
