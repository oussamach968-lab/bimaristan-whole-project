"use client";

import Link from "next/link";
import { BookOpenText, Layers, ShoppingCart } from "lucide-react";
import type { BookCard } from "@/lib/books";
import type { BookPackCard } from "@/lib/book-packs";

import { cn } from "@/lib/utils";
import {
  individualCourses,
  type IndividualCourse,
} from "@/lib/explore-data";

import { T } from "@/components/i18n/lang-provider";
export type ExplorePack = {
  id: string;
  title: string;
  description: string | null;
  priceLabel: string;
  thumbnailUrl: string | null;
  courseCount: number;
};

function RealPackCard({ pack }: { pack: ExplorePack }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-qcm-line bg-card shadow-[0px_1px_2px_0px_rgba(0,0,0,0.05)] dark:border-white/10">
      <Link href={`/dashboard/explore/pack/${pack.id}`} className="relative block aspect-[2/1] w-full bg-gradient-to-br from-qcm-blue/30 to-qcm-tintbg">
        {pack.thumbnailUrl && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={pack.thumbnailUrl} alt={pack.title} className="absolute inset-0 size-full object-cover" />
        )}
        <span className="absolute left-4 top-4 inline-flex items-center gap-1 rounded-full bg-qcm-blue px-3 py-1 text-xs font-semibold text-white">
          <Layers className="size-3.5" /> <T>Pack</T>
        </span>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Link href={`/dashboard/explore/pack/${pack.id}`}>
          <h4 className="text-xl font-semibold text-foreground hover:text-qcm-blue"><T>{pack.title}</T></h4>
        </Link>
        <p className="text-sm text-qcm-muted dark:text-foreground/70">
          {pack.courseCount} <T>course</T><T>{pack.courseCount === 1 ? "" : "s"}</T> <T>included</T>
        </p>
        <div className="mt-2 flex items-center justify-between border-t border-qcm-line pt-3 dark:border-white/10">
          <p className="text-base font-semibold text-foreground"><T>{pack.priceLabel}</T></p>
          <Link
            href={`/dashboard/explore/pack/${pack.id}`}
            className="inline-flex items-center gap-2 rounded-lg bg-black px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-black/85 dark:bg-white dark:text-ink"
          >
            <ShoppingCart className="size-3.5" aria-hidden /> <T>View pack</T>
          </Link>
        </div>
      </div>
    </article>
  );
}

function CourseCard({ course }: { course: IndividualCourse }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-qcm-line bg-card shadow-[0px_1px_2px_0px_rgba(0,0,0,0.05)] dark:border-white/10">
      <Link href={`/dashboard/courses/${course.slug ?? course.id}`} className="relative block aspect-[2/1] w-full">
        {course.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={course.image}
            alt={course.title}
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <div className="size-full bg-gradient-to-br from-qcm-tintbg to-qcm-step dark:from-white/10 dark:to-white/5" />
        )}
        <span className="absolute bottom-4 left-4 rounded bg-white/90 px-2 py-1 text-xs font-semibold text-black backdrop-blur-sm">
          <T>{course.year ?? course.category}</T>
        </span>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Link href={`/dashboard/courses/${course.slug ?? course.id}`}>
          <h4 className="text-xl font-semibold text-foreground hover:text-qcm-blue">
            <T>{course.title}</T>
          </h4>
        </Link>
        {course.instructorName && (
          <p className="text-xs font-medium text-qcm-blue">
            <T>{course.instructorName}</T>
          </p>
        )}
        <p className="text-sm text-qcm-muted dark:text-foreground/70">
          <T>{course.description}</T>
        </p>
        <div className="mt-2 flex items-center justify-between border-t border-qcm-line pt-3 dark:border-white/10">
          <div className="flex items-center gap-2">
            <p className="text-base font-semibold text-foreground"><T>{course.price}</T></p>
            {course.originalPrice && (
              <>
                <span className="text-sm text-qcm-muted line-through dark:text-foreground/50">
                  <T>{course.originalPrice}</T>
                </span>
                {course.discountPercent ? (
                  <span className="rounded-full bg-qcm-danger px-2 py-0.5 text-[10px] font-bold text-white">
                    -{course.discountPercent}%
                  </span>
                ) : null}
              </>
            )}
          </div>
          <button
            type="button"
            aria-label={`Add ${course.title} to cart`}
            className="flex size-9 items-center justify-center rounded-full text-qcm-blue transition-colors hover:bg-qcm-blue/10"
          >
            <ShoppingCart className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    </article>
  );
}

const PLAN_SHORT: Record<string, string> = { exam: "Exam", yearly: "Year", lifetime: "Life" };
const KIND_LABEL: Record<string, string> = { resume: "Summary", reorganization: "Reorganization", mcq: "MCQ book", others: "Others (doctors)" };

function EbookPackTile({ pack }: { pack: BookPackCard }) {
  const href = `/dashboard/ebook-packs/${pack.slug}`;
  const save = Math.max(0, ...pack.plans.map((p) => p.separate - p.price));
  return (
    <article className="flex flex-col gap-4 rounded-xl border border-[#e7dcc8] bg-[#fffaf0] p-4 shadow-[0px_1px_2px_0px_rgba(0,0,0,0.05)] sm:flex-row dark:border-white/10 dark:bg-white/5" data-testid="ebook-pack-card">
      <Link href={href} className="relative flex h-36 shrink-0 items-end sm:w-48" aria-hidden tabIndex={-1}>
        {pack.books.slice(0, 3).map((b, i) => (
          <span key={b.id} className="absolute bottom-0 block aspect-[3/4] w-24 overflow-hidden rounded-r-md rounded-l-sm bg-gradient-to-br from-[#7a3b1d] to-[#3d1d0e] shadow-[6px_8px_16px_-6px_rgba(60,40,10,0.5)]" style={{ left: `${i * 34}px`, zIndex: 3 - i, transform: `rotate(${(i - 1) * 5}deg)` }}>
            {b.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.cover} alt="" className="absolute inset-0 size-full object-cover" />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-[#f6e7c8]"><BookOpenText className="size-6" /></span>
            )}
          </span>
        ))}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7a3b1d] dark:text-[#e7c9a0]"><T>Ebook pack</T> · {pack.books.length} <T>books</T></p>
        <Link href={href}><h4 className="mt-1 line-clamp-2 font-serif text-lg font-bold leading-snug text-foreground hover:underline" data-testid="ebook-pack-title">{pack.title}</h4></Link>
        <p className="line-clamp-2 text-sm text-qcm-muted dark:text-foreground/70">{pack.books.map((b) => b.title).join(" · ")}</p>
        <div className="mt-auto flex flex-wrap items-center gap-3 pt-3">
          <ul className="flex flex-wrap gap-1.5" data-testid="ebook-pack-plans">
            {pack.plans.map((p) => (
              <li key={p.plan} className="rounded-md border border-[#e2d5bd] bg-white/60 px-2 py-1 text-xs dark:border-white/15 dark:bg-white/5">
                <span className="font-semibold text-foreground"><T>{PLAN_SHORT[p.plan]}</T></span>{" "}
                <span className="text-qcm-muted dark:text-foreground/70">{p.price > 0 ? `${p.price.toLocaleString("en-US")} DZD` : <T>Free</T>}</span>
              </li>
            ))}
          </ul>
          {save > 0 && <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"><T>You save</T> <T>up to</T> {save.toLocaleString("en-US")} DZD</span>}
          <Link href={href} className="ml-auto inline-flex items-center gap-2 rounded-lg bg-[#7a3b1d] px-4 py-2 text-sm font-medium text-[#f6e7c8] hover:bg-[#62301a]"><T>View pack</T></Link>
        </div>
      </div>
    </article>
  );
}

function EbookCard({ book }: { book: BookCard }) {
  const href = `/dashboard/books/${book.slug}`;
  return (
    <article className="flex gap-4 rounded-xl border border-[#e7dcc8] bg-[#fffaf0] p-4 shadow-[0px_1px_2px_0px_rgba(0,0,0,0.05)] dark:border-white/10 dark:bg-white/5" data-testid="ebook-card">
      <Link href={href} className="relative block aspect-[3/4] w-28 shrink-0 overflow-hidden rounded-r-md rounded-l-sm bg-gradient-to-br from-[#7a3b1d] to-[#3d1d0e] shadow-[6px_8px_16px_-6px_rgba(60,40,10,0.5)] sm:w-32">
        {book.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={book.cover} alt={book.title} className="absolute inset-0 size-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[#f6e7c8]"><BookOpenText className="size-8" aria-hidden /></span>
        )}
        <span aria-hidden className="absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/35 to-transparent" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7a3b1d] dark:text-[#e7c9a0]">
          <T>{KIND_LABEL[book.kind] ?? book.kind}</T>
          {book.year ? <> · <T>{book.year}</T></> : null}
        </p>
        <Link href={href}>
          <h4 className="mt-1 line-clamp-2 font-serif text-lg font-bold leading-snug text-foreground hover:underline" data-testid="ebook-title">{book.title}</h4>
        </Link>
        <p className="text-sm italic text-qcm-muted dark:text-foreground/70" data-testid="ebook-author">
          <T>by</T> {book.author}
        </p>
        <div className="mt-auto pt-3">
          {book.free ? (
            <p className="text-base font-semibold text-foreground"><T>Free</T></p>
          ) : (
            <ul className="flex flex-wrap gap-1.5" data-testid="ebook-plans">
              {book.plans.map((p) => (
                <li key={p.plan} className="rounded-md border border-[#e2d5bd] bg-white/60 px-2 py-1 text-xs dark:border-white/15 dark:bg-white/5">
                  <span className="font-semibold text-foreground"><T>{PLAN_SHORT[p.plan]}</T></span>{" "}
                  <span className="text-qcm-muted dark:text-foreground/70">{p.price > 0 ? `${p.price.toLocaleString("en-US")} DZD` : <T>Free</T>}</span>
                </li>
              ))}
            </ul>
          )}
          <Link href={href} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#7a3b1d] px-4 py-2 text-sm font-medium text-[#f6e7c8] hover:bg-[#62301a]">
            <BookOpenText className="size-3.5" aria-hidden /> <T>View book</T>
          </Link>
        </div>
      </div>
    </article>
  );
}

export function ExploreMarketplace({
  view,
  query,
  specialty,
  courses,
  realPacks = [],
  books = [],
  bookPacks = [],
  bookKind = "all",
}: {
  view: string;
  query: string;
  specialty: string;
  courses?: IndividualCourse[];
  realPacks?: ExplorePack[];
  books?: BookCard[];
  bookPacks?: BookPackCard[];
  bookKind?: string;
}) {
  const q = query.trim().toLowerCase();
  const matchesYear = (courseYear: string | null | undefined) =>
    specialty === "All Years" || (courseYear ?? "").toLowerCase() === specialty.toLowerCase();

  const showPacks = view === "All" || view === "Course Packs";
  const showCourses = view === "All" || view === "Individual Courses";
  const showBooks = view === "All" || view === "Ebooks";
  const filteredBooks = books.filter(
    (b) =>
      (!q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)) &&
      (specialty === "All Years" || !b.year || b.year.toLowerCase() === specialty.toLowerCase()) &&
      (bookKind === "all" || b.kind === bookKind)
  );

  const filteredPacks = bookPacks.filter(
    (p) => !q || p.title.toLowerCase().includes(q) || p.books.some((b) => b.title.toLowerCase().includes(q))
  );

  // Real courses from the DB when provided; fall back to mock for design preview.
  const sourceCourses = courses ?? individualCourses;
  const filteredCourses = sourceCourses.filter((c) => {
    const matchesQuery =
      !q || c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
    return matchesQuery && matchesYear(c.year);
  });

  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-12 font-inter">
      {/* Course Packs */}
      {showPacks && realPacks.length > 0 && (
        <section className="flex flex-col gap-6">
          <header>
            <h2 className="text-[32px] font-semibold tracking-tight text-foreground">
              <T>Course Packs</T>
            </h2>
            <p className="text-base text-qcm-muted dark:text-foreground/70">
              <T>Bundles of courses at one price.</T>
            </p>
          </header>
          <div className="grid gap-6 md:grid-cols-2">
            {realPacks
              .filter((p) => !q || p.title.toLowerCase().includes(q))
              .map((pack) => (
                <RealPackCard key={pack.id} pack={pack} />
              ))}
          </div>
        </section>
      )}

      {/* Individual Courses */}
      {showCourses && (
        <section className="flex flex-col gap-6">
          <header>
            <h2 className="text-[32px] font-semibold tracking-tight text-foreground">
              <T>Individual Courses</T>
            </h2>
            <p className="text-base text-qcm-muted dark:text-foreground/70">
              <T>Deep dives into specific medical topics and clinical skills.</T>
            </p>
          </header>
          {filteredCourses.length ? (
            <div className="grid gap-6 md:grid-cols-2">
              {filteredCourses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-qcm-line bg-card p-8 text-center text-qcm-muted dark:border-white/10 dark:text-foreground/60">
              <T>No courses match your filters.</T>
            </p>
          )}
        </section>
      )}
      {/* Ebooks */}
      {showBooks && (view === "Ebooks" || filteredBooks.length > 0 || filteredPacks.length > 0) && (
        <section className="flex flex-col gap-6" data-testid="ebooks-section">
          <header>
            <h2 className="font-serif text-[32px] font-semibold tracking-tight text-foreground">
              <T>Ebooks</T>
            </h2>
            <p className="text-base text-qcm-muted dark:text-foreground/70">
              <T>Summaries, reorganizations and MCQ books to read inside Bimaristan.</T>
            </p>
          </header>
          {filteredPacks.length > 0 && (
            <div className="grid gap-6 md:grid-cols-2" data-testid="ebook-packs">
              {filteredPacks.map((p) => (
                <EbookPackTile key={p.id} pack={p} />
              ))}
            </div>
          )}
          {filteredBooks.length ? (
            <div className="grid gap-6 md:grid-cols-2">
              {filteredBooks.map((b) => (
                <EbookCard key={b.id} book={b} />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-qcm-line bg-card p-8 text-center text-qcm-muted dark:border-white/10 dark:text-foreground/60">
              <T>No ebooks match your filters.</T>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
