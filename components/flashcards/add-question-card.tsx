"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Layers, Loader2, Plus } from "lucide-react";

import { addQuestionToFlashcards, myDecksForPicker, type DeckPick } from "@/app/(app)/dashboard/flashcards/question-actions";
import { T, useT } from "@/components/i18n/lang-provider";
import { cn } from "@/lib/utils";

/** "Add to flashcards" under a question the student got wrong (card = question + correct choices). */
export function AddQuestionCard({ questionId, en, className }: { questionId: string; en: boolean; className?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [decks, setDecks] = useState<DeckPick[] | null>(null);
  const [target, setTarget] = useState("new");
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggle = () => {
    setError(null);
    if (!open && decks === null)
      start(async () => {
        const list = await myDecksForPicker();
        setDecks(list);
        const mistakes = list.find((d) => d.title === "Mistakes");
        setTarget(mistakes?.id ?? "new");
      });
    setOpen((o) => !o);
  };

  const add = () =>
    start(async () => {
      setError(null);
      const r = await addQuestionToFlashcards(questionId, target, en ? "en" : "fr");
      if (!r.ok) return setError(r.error);
      setDone(r.deckTitle);
      setOpen(false);
    });

  if (done)
    return (
      <p className={cn("inline-flex items-center gap-1.5 text-sm font-medium text-qcm-teal", className)} data-testid="flashcard-added" role="status">
        <CheckCircle2 className="size-4" aria-hidden /> {t("Added to flashcards ({deck})", { deck: done })}
      </p>
    );

  return (
    <div className={className}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line bg-card px-3 py-2 text-sm font-semibold text-foreground hover:border-qcm-blue dark:border-white/15"
        data-testid="add-flashcard"
      >
        <Layers className="size-4 text-qcm-blue" aria-hidden /> <T>Add to flashcards</T>
      </button>
      {open && (
        <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-qcm-line bg-card p-3 dark:border-white/15" data-testid="flashcard-picker">
          <label className="min-w-[180px] flex-1 text-sm">
            <span className="mb-1 block text-qcm-muted"><T>Deck</T></span>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              disabled={decks === null}
              className="h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15"
              data-testid="flashcard-deck"
            >
              {(decks ?? []).map((d) => (
                <option key={d.id} value={d.id}>{d.title}</option>
              ))}
              {!(decks ?? []).some((d) => d.title === "Mistakes") && <option value="new">{t("New deck: Mistakes")}</option>}
            </select>
          </label>
          <button type="button" onClick={add} disabled={pending || decks === null} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-qcm-blue px-4 text-sm font-semibold text-white disabled:opacity-60" data-testid="flashcard-save">
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} <T>Add</T>
          </button>
          <p className="basis-full text-xs text-qcm-muted"><T>The card shows the question on the front and only the correct choices on the back.</T></p>
          {error && <p role="alert" className="basis-full text-sm text-qcm-danger"><T>{error}</T></p>}
        </div>
      )}
    </div>
  );
}
