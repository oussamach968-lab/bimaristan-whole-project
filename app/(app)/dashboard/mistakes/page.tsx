import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { MistakesView } from "@/components/mistakes/mistakes-view";
import { isUuid } from "@/lib/academic-types";
import { getDecksWithStats } from "@/lib/flashcard-decks-loader";
import { deckPath } from "@/lib/flashcard-types";
import { getMistakesPage } from "@/lib/mistakes-loader";
import { requireUser } from "@/lib/supabase/auth";
import { canUseFlashcards } from "@/lib/flashcard-access";
import { SmartRevisionCard } from "@/components/dashboard/qcm/revision-resume-cards";
import { getRevisionQueue } from "@/lib/qcm-revision";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Mistakes notebook — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function MistakesPage({
  searchParams,
}: {
  searchParams: Promise<{ module?: string; page?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const moduleId = isUuid(sp.module) ? sp.module : null;
  const page = Math.max(1, Math.min(500, Math.floor(Number(sp.page)) || 1));

  const flashcardsOk = await canUseFlashcards(user);
  const [data, decks, revision] = await Promise.all([
    getMistakesPage(moduleId, page),
    flashcardsOk ? getDecksWithStats() : Promise.resolve([]),
    getRevisionQueue(1),
  ]);

  return (
    <DashboardShell title="Mistakes notebook" subtitle="Review the questions you missed">
      <div className="-mt-7 mb-6">
        <SmartRevisionCard due={revision.due} queue={revision.queue} mastered={revision.mastered} nextDue={revision.nextDue} />
      </div>
      {data ? (
        <MistakesView data={data} decks={decks
          .map((d) => ({ id: d.id, title: deckPath(d, decks) }))
          .sort((a, b) => a.title.localeCompare(b.title))} moduleId={moduleId} page={page} canUseFlashcards={flashcardsOk} />
      ) : (
        <p className="text-sm text-qcm-muted dark:text-muted-foreground">
          <T>The Mistakes notebook is not available yet. Please try again in a moment.</T>
        </p>
      )}
    </DashboardShell>
  );
}
