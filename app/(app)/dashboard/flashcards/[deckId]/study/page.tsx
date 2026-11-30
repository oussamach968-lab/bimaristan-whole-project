import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { StudyRunner } from "@/components/flashcards/study-runner";
import { isUuid } from "@/lib/academic-types";
import { requireUser } from "@/lib/supabase/auth";
import { canUseFlashcards } from "@/lib/flashcard-access";
import { FlashcardsLocked } from "@/components/flashcards/subscription-gate";
import { getDeck, getDeckStudyCards } from "@/lib/flashcard-decks-loader";

export const metadata: Metadata = { title: "Study — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function StudyDeckPage({
  params,
  searchParams,
}: {
  params: Promise<{ deckId: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const user = await requireUser();
  const { deckId } = await params;
  const { mode } = await searchParams;
  if (!isUuid(deckId)) notFound();
  if (!(await canUseFlashcards(user))) return <FlashcardsLocked />;

  const deck = await getDeck(deckId);
  if (!deck) notFound();
  const studyMode = mode === "all" ? "all" : "due";
  const cards = await getDeckStudyCards(deckId, studyMode, deck.title);

  return (
    <DashboardShell title={deck.title} subtitle={studyMode === "all" ? "Studying all cards" : "Studying cards due today"}>
      <StudyRunner
        cards={cards}
        showDeck={cards.some((c) => c.deckTitle !== deck.title)}
        backHref={`/dashboard/flashcards/${deckId}`}
        backLabel="Back to the deck"
      />
    </DashboardShell>
  );
}
