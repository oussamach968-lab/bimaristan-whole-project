"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, FolderTree, Layers, Loader2, Pencil, Play, Plus, Trash2, X } from "lucide-react";

import {
  addCard,
  createDeck,
  deleteCard,
  deleteDeck,
  rateCard,
  updateCard,
  updateDeck,
} from "@/app/(app)/dashboard/flashcards/actions";
import {
  LEVELS,
  LEVEL_DAYS,
  LEVEL_LABEL,
  LIMITS,
  dueText,
  type Card,
  type Deck,
  type DeckWithStats,
  type FlashLevel,
} from "@/lib/flashcard-types";
import { cn } from "@/lib/utils";
import { RichText } from "@/components/shared/rich-text";
import { RichTextEditor } from "@/components/shared/rich-text-editor";
import { btn, btnGhost, btnSmall, card, heading, input, levelTone, muted, textarea } from "./styles";

import { T, useT } from "@/components/i18n/lang-provider";
function LevelChip({ card: c }: { card: Pick<Card, "difficulty"> }) {
  const key = c.difficulty ?? "new";
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", levelTone[key])}>
      {c.difficulty ? LEVEL_LABEL[c.difficulty] : <T>{"New"}</T>}
    </span>
  );
}

function CardRow({ c, onError }: { c: Card; onError: (m: string | null) => void }) {
  const tUi = useT();
  const [editing, setEditing] = useState(false);
  const [front, setFront] = useState(c.front);
  const [back, setBack] = useState(c.back);
  const [pending, start] = useTransition();

  function save() {
    onError(null);
    start(async () => {
      const res = await updateCard(c.id, front, back);
      if (!res.ok) return onError(res.error);
      setEditing(false);
    });
  }

  function remove() {
    if (!window.confirm("Delete this card?")) return;
    onError(null);
    start(async () => {
      const res = await deleteCard(c.id);
      if (!res.ok) onError(res.error);
    });
  }

  function setLevel(level: FlashLevel) {
    onError(null);
    start(async () => {
      const res = await rateCard(c.id, level);
      if (!res.ok) onError(res.error);
    });
  }

  if (editing) {
    return (
      <li className={`${card} space-y-3`}>
        <div className="block text-sm">
          <span className="mb-1 block text-qcm-muted dark:text-muted-foreground"><T>Front</T></span>
          <RichTextEditor value={front} onChange={setFront} minHeight={110} maxChars={LIMITS.text} ariaLabel="Front of the card" testId="edit-front" />
        </div>
        <div className="block text-sm">
          <span className="mb-1 block text-qcm-muted dark:text-muted-foreground"><T>Back</T></span>
          <RichTextEditor value={back} onChange={setBack} minHeight={110} maxChars={LIMITS.text} ariaLabel="Back of the card" testId="edit-back" />
        </div>
        <div className="flex gap-2">
          <button type="button" className={btn} onClick={save} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />} <T>Save</T>
          </button>
          <button
            type="button"
            className={btnGhost}
            onClick={() => {
              setEditing(false);
              setFront(c.front);
              setBack(c.back);
            }}
            disabled={pending}
          >
            <X className="size-4" aria-hidden /> <T>Cancel</T>
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className={`${card} !p-4`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-qcm-muted dark:text-muted-foreground"><T>Front</T></p>
          <RichText value={c.front} className="mt-1 text-sm text-ink dark:text-foreground" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-qcm-muted dark:text-muted-foreground"><T>Back</T></p>
          <RichText value={c.back} className="mt-1 text-sm text-ink dark:text-foreground" />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-3 dark:border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          <LevelChip card={c} />
          <span className="text-xs text-qcm-muted dark:text-muted-foreground"><T>{dueText(c)}</T></span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={tUi("Set difficulty")} className="flex gap-1">
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLevel(l)}
                disabled={pending}
                aria-pressed={c.difficulty === l}
                title={`${LEVEL_LABEL[l]}: back in ${LEVEL_DAYS[l]} day${LEVEL_DAYS[l] === 1 ? "" : "s"}`}
                className={cn(
                  "h-8 rounded-btn border px-2.5 text-xs font-medium disabled:opacity-60",
                  c.difficulty === l ? levelTone[l] : "border-qcm-line text-ink hover:bg-tint dark:border-white/15 dark:text-foreground"
                )}
              >
                <T>{LEVEL_LABEL[l]}</T>
              </button>
            ))}
          </div>
          <button type="button" className={btnSmall} onClick={() => setEditing(true)} disabled={pending} aria-label={tUi("Edit card")}>
            <Pencil className="size-3.5" aria-hidden /> <T>Edit</T>
          </button>
          <button type="button" className={btnSmall} onClick={remove} disabled={pending} aria-label={tUi("Delete card")}>
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    </li>
  );
}

export function DeckView({
  deck,
  cards,
  parent = null,
  subDecks = [],
}: {
  deck: Deck;
  cards: Card[];
  /** The deck this sub-deck belongs to (null for a normal deck). */
  parent?: { id: string; title: string } | null;
  /** Sub-decks of this deck (always empty for a sub-deck: one level only). */
  subDecks?: DeckWithStats[];
}) {
  const tUi = useT();
  const router = useRouter();
  const [addingSub, setAddingSub] = useState(false);
  const [subTitle, setSubTitle] = useState("");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(deck.title);
  const [description, setDescription] = useState(deck.description ?? "");
  const [pending, start] = useTransition();

  const now = Date.now();
  const ownDue = cards.filter((c) => new Date(c.nextReviewAt).getTime() <= now).length;
  // Studying a deck includes the cards of its sub-decks.
  const due = ownDue + subDecks.reduce((n, d) => n + d.due, 0);
  const totalCards = cards.length + subDecks.reduce((n, d) => n + d.total, 0);
  const isSub = !!parent;

  function addSubDeck(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await createDeck(subTitle, "", deck.id);
      if (!res.ok) return setError(res.error);
      setSubTitle("");
    });
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await addCard(deck.id, front, back);
      if (!res.ok) return setError(res.error);
      setFront("");
      setBack("");
      setFormKey((k) => k + 1);
    });
  }

  function saveDeck() {
    setError(null);
    start(async () => {
      const res = await updateDeck(deck.id, title, description);
      if (!res.ok) return setError(res.error);
      setRenaming(false);
    });
  }

  function removeDeck() {
    const what = subDecks.length
      ? `the deck "${deck.title}", its ${subDecks.length} sub-deck${subDecks.length === 1 ? "" : "s"} and all ${totalCards} cards`
      : `the ${isSub ? "sub-deck" : "deck"} "${deck.title}" and all ${cards.length} of its cards`;
    if (!window.confirm(`Delete ${what}? This cannot be undone.`)) return;
    setError(null);
    start(async () => {
      const res = await deleteDeck(deck.id);
      if (!res.ok) return setError(res.error);
      router.push(parent ? `/dashboard/flashcards/${parent.id}` : "/dashboard/flashcards");
    });
  }

  return (
    <div className="space-y-6">
      {parent ? (
        <nav aria-label={tUi("Breadcrumb")} className="flex flex-wrap items-center gap-1 text-sm font-medium text-qcm-blue">
          <Link href="/dashboard/flashcards" className="inline-flex items-center gap-1">
            <ArrowLeft className="size-4" aria-hidden /> <T>All decks</T>
          </Link>
          <span className="text-qcm-muted dark:text-muted-foreground" aria-hidden>›</span>
          <Link href={`/dashboard/flashcards/${parent.id}`} className="break-words" data-testid="parent-link">
            <T>{parent.title}</T>
          </Link>
        </nav>
      ) : (
        <Link href="/dashboard/flashcards" className="inline-flex items-center gap-1 text-sm font-medium text-qcm-blue">
          <ArrowLeft className="size-4" aria-hidden /> <T>All decks</T>
        </Link>
      )}

      <section className={card}>
        {renaming ? (
          <div className="space-y-3">
            <label className="block text-sm">
              <span className="mb-1 block text-qcm-muted dark:text-muted-foreground"><T>Deck name</T></span>
              <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.title} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-qcm-muted dark:text-muted-foreground"><T>Description (optional)</T></span>
              <textarea className={textarea} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={LIMITS.description} />
            </label>
            <div className="flex gap-2">
              <button type="button" className={btn} onClick={saveDeck} disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />} <T>Save</T>
              </button>
              <button
                type="button"
                className={btnGhost}
                onClick={() => {
                  setRenaming(false);
                  setTitle(deck.title);
                  setDescription(deck.description ?? "");
                }}
                disabled={pending}
              >
                <T>Cancel</T>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="break-words text-xl font-semibold text-ink dark:text-foreground"><T>{deck.title}</T></h2>
              {deck.description ? <p className={`${muted} mt-1 break-words`}><T>{deck.description}</T></p> : null}
              {isSub ? (
                <p className="mt-1 text-xs font-medium text-qcm-muted dark:text-muted-foreground"><T>Sub-deck of </T><T>{parent!.title}</T></p>
              ) : null}
              <p className="mt-2 text-sm text-ink dark:text-foreground" data-testid="deck-counts">
                {totalCards} <T>card</T><T>{totalCards === 1 ? "" : "s"}</T>
                <span className="text-qcm-muted dark:text-muted-foreground"> · {due} <T>due</T></span>
                {subDecks.length > 0 ? (
                  <span className="text-qcm-muted dark:text-muted-foreground">
                    {" "}
                    · {cards.length} <T>in this deck, </T>{totalCards - cards.length} <T>in sub-decks</T>
                  </span>
                ) : null}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {due > 0 ? (
                <Link href={`/dashboard/flashcards/${deck.id}/study`} className={btn}>
                  <Play className="size-4" aria-hidden /> <T>Study </T>{due} <T>due</T>
                </Link>
              ) : null}
              {totalCards > 0 ? (
                <Link href={`/dashboard/flashcards/${deck.id}/study?mode=all`} className={btnGhost}>
                  <T>Study all</T>
                </Link>
              ) : null}
              <button type="button" className={btnGhost} onClick={() => setRenaming(true)} disabled={pending}>
                <Pencil className="size-4" aria-hidden /> <T>Rename</T>
              </button>
              <button type="button" className={btnGhost} onClick={removeDeck} disabled={pending} aria-label={isSub ? "Delete sub-deck" : "Delete deck"}>
                <Trash2 className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        )}
      </section>

      {!isSub ? (
        <section className={`${card} space-y-4`} aria-labelledby="subdecks-title" data-testid="subdecks">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 id="subdecks-title" className={heading}>
                <T>Sub-decks</T>
              </h3>
              <p className={`${muted} mt-0.5`}><T>For example one sub-deck per lesson. Studying this deck also studies its sub-decks.</T></p>
            </div>
            {!addingSub ? (
              <button type="button" className={btnGhost} onClick={() => setAddingSub(true)}>
                <FolderTree className="size-4" aria-hidden /> <T>New sub-deck</T>
              </button>
            ) : null}
          </div>

          {addingSub ? (
            <form onSubmit={addSubDeck} className="flex flex-wrap items-end gap-2">
              <label className="block min-w-[200px] flex-1 text-sm">
                <span className="mb-1 block text-qcm-muted dark:text-muted-foreground"><T>Sub-deck name</T></span>
                <input
                  className={input}
                  value={subTitle}
                  onChange={(e) => setSubTitle(e.target.value)}
                  maxLength={LIMITS.title}
                  placeholder={tUi("e.g. Lesson 1 — Heart anatomy")}
                  autoFocus
                  required
                />
              </label>
              <button type="submit" className={btn} disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} <T>Create sub-deck</T>
              </button>
              <button type="button" className={btnGhost} onClick={() => { setAddingSub(false); setSubTitle(""); }} disabled={pending}>
                <T>Done</T>
              </button>
            </form>
          ) : null}

          {subDecks.length === 0 ? (
            <p className={muted}><T>No sub-decks yet.</T></p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {subDecks.map((d) => (
                <li key={d.id} className="hairline flex min-w-0 flex-col rounded-card border p-4" data-testid="subdeck-item">
                  <Link href={`/dashboard/flashcards/${d.id}`} className="group flex min-w-0 flex-1 items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-tint text-primary">
                      <Layers className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block break-words font-medium text-ink group-hover:text-primary dark:text-foreground"><T>{d.title}</T></span>
                      <span className="mt-0.5 block text-sm text-qcm-muted dark:text-muted-foreground">
                        {d.total} <T>card</T><T>{d.total === 1 ? "" : "s"}</T> · {d.due} <T>due</T>
                      </span>
                    </span>
                  </Link>
                  <div className="mt-3 flex gap-2">
                    {d.due > 0 ? (
                      <Link href={`/dashboard/flashcards/${d.id}/study`} className={btnSmall}>
                        <Play className="size-3.5" aria-hidden /> <T>Study </T>{d.due}
                      </Link>
                    ) : null}
                    <Link href={`/dashboard/flashcards/${d.id}`} className={btnSmall}>
                      <T>Open</T>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <form onSubmit={add} className={`${card} space-y-4`}>
        <h3 className={heading}>{subDecks.length > 0 ? <T>{"Add a card to this deck"}</T> : <T>{"Add a card"}</T>}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="block text-sm">
            <span className="mb-1 block text-qcm-muted dark:text-muted-foreground"><T>Front (question)</T></span>
            <RichTextEditor key={`f${formKey}`} value={front} onChange={setFront} minHeight={120} maxChars={LIMITS.text} ariaLabel="Front of the card" testId="add-front" placeholder={tUi("Write the question…")} />
          </div>
          <div className="block text-sm">
            <span className="mb-1 block text-qcm-muted dark:text-muted-foreground"><T>Back (answer)</T></span>
            <RichTextEditor key={`b${formKey}`} value={back} onChange={setBack} minHeight={120} maxChars={LIMITS.text} ariaLabel="Back of the card" testId="add-back" placeholder={tUi("Write the answer…")} />
          </div>
        </div>
        <button type="submit" className={btn} disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} <T>Add card</T>
        </button>
        <p className="text-xs text-qcm-muted dark:text-muted-foreground">
          <T>A new card is due right away. After you rate it, it returns after </T>{LEVEL_DAYS.hard} <T>day (Hard), </T>{LEVEL_DAYS.medium} <T>days (Medium) or </T>{LEVEL_DAYS.easy} <T>days (Easy).</T>
        </p>
      </form>

      {error ? (
        <p role="alert" className="rounded-btn border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-400/40 dark:bg-red-500/10 dark:text-red-200">
          <T>{error}</T>
        </p>
      ) : null}

      {cards.length === 0 ? (
        <p className={muted}>{subDecks.length > 0 ? <T>{"No cards directly in this deck. Open a sub-deck to add cards there, or add one above."}</T> : <T>{"This deck is empty. Add your first card above."}</T>}</p>
      ) : (
        <ul className="space-y-3">
          {cards.map((c) => (
            <CardRow key={c.id} c={c} onError={setError} />
          ))}
        </ul>
      )}
    </div>
  );
}
