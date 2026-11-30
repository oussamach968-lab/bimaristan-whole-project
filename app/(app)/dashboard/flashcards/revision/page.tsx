import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { StudyRunner } from "@/components/flashcards/study-runner";
import { requireUser } from "@/lib/supabase/auth";
import { canUseFlashcards } from "@/lib/flashcard-access";
import { FlashcardsLocked } from "@/components/flashcards/subscription-gate";
import { getDueCount, getRevisionCards } from "@/lib/flashcard-decks-loader";

export const metadata: Metadata = { title: "Revision deck — Bimaristan" };
export const dynamic = "force-dynamic";

const ROUND = 50;

/** Every card due today, from every deck, in rounds of 50. */
export default async function RevisionPage() {
  const user = await requireUser();
  if (!(await canUseFlashcards(user))) return <FlashcardsLocked title="Revision deck" />;
  const [cards, dueTotal] = await Promise.all([getRevisionCards(ROUND), getDueCount()]);

  return (
    <DashboardShell title="Revision deck" subtitle="Cards due today from all your decks">
      <StudyRunner
        cards={cards}
        backHref="/dashboard/flashcards"
        backLabel="Back to my decks"
        showDeck
        moreWaiting={dueTotal > cards.length}
      />
    </DashboardShell>
  );
}
