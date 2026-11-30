"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Layers, Loader2, Plus, Play } from "lucide-react";

import { createDeck } from "@/app/(app)/dashboard/flashcards/actions";
import { LIMITS, LEVEL_DAYS, type DeckNode } from "@/lib/flashcard-types";
import { btn, btnGhost, card, heading, input, muted, textarea } from "./styles";

import { T, useT } from "@/components/i18n/lang-provider";
export function DecksView({ decks, dueTotal }: { decks: DeckNode[]; dueTotal: number }) {
  const tUi = useT();
  const router = useRouter();
  const [creating, setCreating] = useState(decks.length === 0);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await createDeck(title, description);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(`/dashboard/flashcards/${res.id}`);
    });
  }

  return (
    <div className="space-y-6">
      {/* Revision deck: every card due today, from all decks */}
      <section className={`${card} border-primary/30`} aria-labelledby="revision-title">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-primary">
              <CalendarClock className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 id="revision-title" className={heading}>
                <T>Revision deck</T>
              </h2>
              <p className={`${muted} mt-0.5`}>
                {dueTotal > 0
                  ? `${dueTotal} card${dueTotal === 1 ? "" : "s"} to review today, from all your decks.`
                  : <T>{"You are all caught up. Cards come back here when their review date arrives."}</T>}
              </p>
              <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">
                <T>Rate a card Hard, Medium or Easy and it returns after </T>{LEVEL_DAYS.hard}, {LEVEL_DAYS.medium} <T>or</T>{" "}
                {LEVEL_DAYS.easy} <T>days.</T>
              </p>
            </div>
          </div>
          {dueTotal > 0 ? (
            <Link href="/dashboard/flashcards/revision" className={btn}>
              <Play className="size-4" aria-hidden /> <T>Start revision</T>
            </Link>
          ) : null}
        </div>
      </section>

      {/* New deck */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={heading}><T>My decks</T></h2>
        {!creating ? (
          <button type="button" className={btn} onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden /> <T>New deck</T>
          </button>
        ) : null}
      </section>

      {creating ? (
        <form onSubmit={submit} className={`${card} space-y-4`}>
          <h3 className={heading}><T>Create a deck</T></h3>
          <label className="block text-sm">
            <span className="mb-1 block text-qcm-muted dark:text-muted-foreground"><T>Deck name</T></span>
            <input
              className={input}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={LIMITS.title}
              placeholder={tUi("e.g. Anatomy — upper limb")}
              autoFocus
              required
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-qcm-muted dark:text-muted-foreground"><T>Description (optional)</T></span>
            <textarea
              className={textarea}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={LIMITS.description}
            />
          </label>
          {error ? (
            <p role="alert" className="text-sm text-qcm-danger">
              <T>{error}</T>
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={btn} disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
              <T>Create deck</T>
            </button>
            {decks.length > 0 ? (
              <button type="button" className={btnGhost} onClick={() => setCreating(false)} disabled={pending}>
                <T>Cancel</T>
              </button>
            ) : null}
          </div>
        </form>
      ) : null}

      {decks.length === 0 ? (
        <p className={muted}><T>Create your first deck, then add cards to it. Cards you rate will come back in the Revision deck.</T></p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {decks.map((d) => (
            <li key={d.id} className={`${card} flex min-w-0 flex-col`}>
              <Link href={`/dashboard/flashcards/${d.id}`} className="group min-w-0 flex-1">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-tint text-primary">
                    <Layers className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h3 className="break-words font-medium text-ink group-hover:text-primary dark:text-foreground"><T>{d.title}</T></h3>
                    {d.description ? (
                      <p className="mt-0.5 line-clamp-2 break-words text-sm text-qcm-muted dark:text-muted-foreground"><T>{d.description}</T></p>
                    ) : null}
                  </div>
                </div>
                <p className="mt-4 text-sm text-ink dark:text-foreground">
                  {d.allTotal} <T>card</T><T>{d.allTotal === 1 ? "" : "s"}</T>
                  <span className="text-qcm-muted dark:text-muted-foreground">
                    {" "}
                    · {d.allDue} <T>due</T><T>{d.allNew > 0 ? ` · ${d.allNew} new` : ""}</T>
                  </span>
                </p>
                {d.subDecks.length > 0 ? (
                  <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground" data-testid="subdeck-count">
                    {d.subDecks.length} <T>sub-deck</T><T>{d.subDecks.length === 1 ? "" : "s"}</T>
                  </p>
                ) : null}
              </Link>
              <div className="mt-4 flex gap-2">
                {d.allDue > 0 ? (
                  <Link href={`/dashboard/flashcards/${d.id}/study`} className={btn}>
                    <Play className="size-4" aria-hidden /> <T>Study </T>{d.allDue}
                  </Link>
                ) : null}
                <Link href={`/dashboard/flashcards/${d.id}`} className={btnGhost}>
                  <T>Open</T>
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
