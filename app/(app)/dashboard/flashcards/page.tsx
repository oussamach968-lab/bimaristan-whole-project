import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DecksView } from "@/components/flashcards/decks-view";
import { requireUser } from "@/lib/supabase/auth";
import { canUseFlashcards } from "@/lib/flashcard-access";
import { FlashcardsLocked } from "@/components/flashcards/subscription-gate";
import { getDecksWithStats } from "@/lib/flashcard-decks-loader";
import { buildDeckTree } from "@/lib/flashcard-types";

export const metadata: Metadata = { title: "Flashcards — Bimaristan" };

export default async function FlashcardsPage() {
  const user = await requireUser();
  if (!(await canUseFlashcards(user))) return <FlashcardsLocked />;
  const decks = await getDecksWithStats();
  const dueTotal = decks.reduce((s, d) => s + d.due, 0);

  return (
    <DashboardShell title="Flashcards" subtitle="Your decks and your daily revision">
      <DecksView decks={buildDeckTree(decks)} dueTotal={dueTotal} />
    </DashboardShell>
  );
}
