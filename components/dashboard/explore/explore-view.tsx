"use client";

import { useState } from "react";

import { ExploreFilters } from "@/components/dashboard/explore/explore-filters";
import { ExploreMarketplace, type ExplorePack } from "@/components/dashboard/explore/explore-marketplace";
import { viewTypes, type IndividualCourse } from "@/lib/explore-data";
import type { BookCard } from "@/lib/books";
import type { BookPackCard } from "@/lib/book-packs";

import { T } from "@/components/i18n/lang-provider";
export function ExploreView({
  courses,
  packs = [],
  books = [],
  bookPacks = [],
  initialQuery = "",
  initialView = "All",
}: {
  courses?: IndividualCourse[];
  packs?: ExplorePack[];
  books?: BookCard[];
  bookPacks?: BookPackCard[];
  /** Prefilled from the header search (?q=). */
  initialQuery?: string;
  initialView?: (typeof viewTypes)[number];
}) {
  const [query, setQuery] = useState(initialQuery);
  const [view, setView] = useState<(typeof viewTypes)[number]>(initialView);
  const [bookKind, setBookKind] = useState("all");
  const [specialty, setSpecialty] = useState("All Years");

  return (
    <div className="font-inter">
      {/* Heading */}
      <header className="mb-6 flex flex-col gap-4">
        <h1 className="bg-gradient-to-r from-foreground to-qcm-blue bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-5xl">
          <T>Explore Bimaristan Marketplace</T>
        </h1>
        <p className="max-w-2xl text-lg text-qcm-muted dark:text-foreground/70">
          <T>Access curated medical course packs, individual specialties, and
          expert-led certifications designed for the modern medical student.</T>
        </p>
      </header>

      <ExploreFilters
        query={query}
        onQuery={setQuery}
        view={view}
        onView={setView}
        specialty={specialty}
        onSpecialty={setSpecialty}
        bookKind={bookKind}
        onBookKind={setBookKind}
      />

      <div className="pt-8">
        <ExploreMarketplace
          view={view}
          query={query}
          specialty={specialty}
          courses={courses}
          realPacks={packs}
          books={books}
          bookPacks={bookPacks}
          bookKind={bookKind}
        />
      </div>
    </div>
  );
}
