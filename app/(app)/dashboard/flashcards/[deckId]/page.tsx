import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DeckView } from "@/components/flashcards/deck-view";
import { isUuid } from "@/lib/academic-types";
import { requireUser } from "@/lib/supabase/auth";
import { canUseFlashcards } from "@/lib/flashcard-access";
import { FlashcardsLocked } from "@/components/flashcards/subscription-gate";
import { getDecksWithStats, getDeckCards } from "@/lib/flashcard-decks-loader";

export const metadata: Metadata = { title: "Deck — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function DeckPage({ params }: { params: Promise<{ deckId: string }> }) {
  const user = await requireUser();
  const { deckId } = await params;
  if (!isUuid(deckId)) notFound();
  if (!(await canUseFlashcards(user))) return <FlashcardsLocked />;

  const all = await getDecksWithStats();
  const deck = all.find((d) => d.id === deckId);
  if (!deck) notFound();
  const parent = deck.parentId ? all.find((d) => d.id === deck.parentId) ?? null : null;
  const subDecks = all.filter((d) => d.parentId === deck.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const cards = await getDeckCards(deckId);

  return (
    <DashboardShell title="Flashcards" subtitle={parent ? `${parent.title} › ${deck.title}` : deck.title}>
      <DeckView deck={deck} cards={cards} parent={parent ? { id: parent.id, title: parent.title } : null} subDecks={subDecks} />
    </DashboardShell>
  );
}
