import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { isUuid } from "@/lib/academic-types";
import { bookmarksPage } from "@/lib/bookmarks";
import { requireUser } from "@/lib/supabase/auth";
import { BookmarksList } from "./bookmarks-list";

export const metadata: Metadata = { title: "My bookmarks — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function BookmarksPage({ searchParams }: { searchParams: Promise<{ module?: string; page?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const moduleId = isUuid(sp.module) ? sp.module : null;
  const page = Math.max(1, Math.min(200, Math.floor(Number(sp.page)) || 1));
  const data = await bookmarksPage(user.id, moduleId, page);
  return (
    <DashboardShell title="My bookmarks" subtitle="Questions you saved to review">
      <BookmarksList data={data} moduleId={moduleId} page={page} />
    </DashboardShell>
  );
}
