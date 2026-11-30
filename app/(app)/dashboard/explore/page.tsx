import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExploreView } from "@/components/dashboard/explore/explore-view";
import { getPublishedCourses } from "@/lib/courses-loader";
import { getActivePacks } from "@/lib/packs-loader";
import { publishedBooks } from "@/lib/books";
import { activeBookPacks } from "@/lib/book-packs";

export const metadata: Metadata = {
  title: "Explore — Bimaristan",
};

/** Figma frame 98:3755 — "Explore" marketplace (now reading real courses + packs) */
export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; view?: string }>;
}) {
  const { q, view } = await searchParams;
  const initialQuery = (q ?? "").trim().slice(0, 100);
  const [courses, packs, books, bookPacks] = await Promise.all([getPublishedCourses(), getActivePacks(), publishedBooks(), activeBookPacks()]);

  const realPacks = packs.map((p) => ({
    id: p.id,
    title: p.title,
    description: p.description,
    priceLabel: p.priceLabel,
    thumbnailUrl: p.thumbnailUrl,
    courseCount: p.courseCount,
  }));

  return (
    <DashboardShell title="Explore">
      <ExploreView key={initialQuery} courses={courses} packs={realPacks} books={books} bookPacks={bookPacks} initialQuery={initialQuery} initialView={view === "ebooks" ? "Ebooks" : view === "packs" ? "Course Packs" : view === "courses" ? "Individual Courses" : "All"} />
    </DashboardShell>
  );
}
