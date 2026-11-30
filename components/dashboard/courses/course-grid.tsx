"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Heart, PlayCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import { courseFilters, myCourses, type CourseCard } from "@/lib/courses-data";
import { setCourseFavorite } from "@/app/(app)/dashboard/courses/progress-actions";

import { T, useT } from "@/components/i18n/lang-provider";
function Card({
  course,
  canFavorite,
  onToggleFavorite,
}: {
  course: CourseCard;
  canFavorite: boolean;
  onToggleFavorite: (course: CourseCard) => void;
}) {
  const tUi = useT();
  const done = !!course.completed;
  const hasCounts = typeof course.totalLessons === "number" && course.totalLessons > 0;
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl border border-qcm-line/30 bg-card transition-shadow hover:shadow-lg dark:border-white/10" data-testid="course-card">
      <Link
        href={`/dashboard/courses/${course.slug ?? course.id}`}
        className="flex flex-1 flex-col"
      >
        {/* Image + category pill */}
        <div className="relative aspect-[2/1] w-full overflow-hidden">
          {/* Plain img so any pasted thumbnail host works without next.config */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={course.image}
            alt={course.title}
            className="absolute inset-0 size-full object-cover transition-transform group-hover:scale-105"
          />
          <span className="absolute left-4 top-2.5 rounded-full bg-white/90 px-2 py-1.5 text-xs font-semibold text-qcm-blue backdrop-blur-sm">
            <T>{course.category}</T>
          </span>
          {done && (
            <span
              data-testid="completed-badge"
              className="absolute bottom-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
            >
              <CheckCircle2 className="size-3.5" aria-hidden />
              <T>Completed</T>
            </span>
          )}
        </div>

        {/* Body */}
        <div className="flex flex-col gap-1 p-4">
          <h3 className="text-xl font-semibold leading-tight text-qcm-ink dark:text-foreground">
            <T>{course.title}</T>
          </h3>
          <p className="text-sm font-medium tracking-wide text-qcm-muted dark:text-foreground/70">
            <T>{course.instructor}</T>
          </p>

          {/* Next lesson */}
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-qcm-line/20 bg-qcm-tintbg p-[9px] dark:border-white/10 dark:bg-white/5">
            {done ? (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" strokeWidth={1.75} aria-hidden />
            ) : (
              <PlayCircle className="size-4 shrink-0 text-qcm-blue" strokeWidth={1.75} aria-hidden />
            )}
            <div className="min-w-0">
              <p className="text-xs text-qcm-muted dark:text-foreground/60">{done ? <T>{"STATUS"}</T> : <T>{"NEXT LESSON"}</T>}</p>
              <p className="truncate text-sm font-medium tracking-wide text-qcm-ink dark:text-foreground">
                <T>{course.nextLesson}</T>
              </p>
            </div>
          </div>

          {/* Progress */}
          <div className="mt-5 flex items-center gap-4">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#d3e4fe]/30 dark:bg-white/10"
              role="progressbar"
              aria-valuenow={course.progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={tUi("Course progress")}
            >
              <div
                className={cn("h-full rounded-full", done ? "bg-emerald-600" : "bg-qcm-blue")}
                style={{ width: `${course.progress}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-qcm-muted dark:text-foreground/70" data-testid="card-percent">
              {course.progress}%
            </span>
          </div>
          {hasCounts && (
            <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60" data-testid="card-lessons">
              {course.completedLessons ?? 0} <T>of </T>{course.totalLessons} <T>lessons</T>
            </p>
          )}
        </div>
      </Link>

      {canFavorite && (
        <button
          type="button"
          onClick={() => onToggleFavorite(course)}
          aria-pressed={!!course.favorite}
          aria-label={course.favorite ? "Remove from favorites" : "Add to favorites"}
          data-testid="fav-btn"
          className="absolute right-3 top-2.5 flex size-9 items-center justify-center rounded-full bg-white/90 shadow-sm backdrop-blur-sm transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qcm-blue"
        >
          <Heart
            className={cn("size-[18px]", course.favorite ? "fill-rose-500 text-rose-500" : "text-qcm-muted")}
            strokeWidth={1.75}
            aria-hidden
          />
        </button>
      )}
    </div>
  );
}

type SortKey = "recent" | "title" | "progress";

export function CourseGrid({ courses }: { courses?: CourseCard[] }) {
  const tUi = useT();
  const real = courses !== undefined;
  const [filter, setFilter] = useState<(typeof courseFilters)[number]>("Active Courses");
  const [sort, setSort] = useState<SortKey>("recent");
  const [favOverride, setFavOverride] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const base = courses ?? myCourses;
  const list = useMemo(
    () => base.map((c) => (c.id in favOverride ? { ...c, favorite: favOverride[c.id] } : c)),
    [base, favOverride]
  );

  const visible = useMemo(() => {
    const filtered = list.filter((c) =>
      filter === "Completed" ? !!c.completed : filter === "Favorites" ? !!c.favorite : !c.completed
    );
    const sorted = [...filtered];
    if (sort === "title") sorted.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === "progress") sorted.sort((a, b) => b.progress - a.progress || a.title.localeCompare(b.title));
    else sorted.sort((a, b) => (Date.parse(b.lastActivityAt ?? "") || 0) - (Date.parse(a.lastActivityAt ?? "") || 0));
    return sorted;
  }, [list, filter, sort]);

  function toggleFavorite(course: CourseCard) {
    const next = !course.favorite;
    setError(null);
    setFavOverride((m) => ({ ...m, [course.id]: next }));
    startTransition(async () => {
      const res = await setCourseFavorite(course.id, next);
      if (!res.ok) {
        setFavOverride((m) => ({ ...m, [course.id]: !next }));
        setError(res.error);
      }
    });
  }

  const emptyText: Record<(typeof courseFilters)[number], [string, string]> = {
    "Active Courses": list.length === 0
      ? ["You haven't enrolled in any courses yet.", "Browse the marketplace to find your first course."]
      : ["No courses in progress.", "Everything you enrolled in is completed. Nice work!"],
    Completed: ["No completed courses yet.", "Finish every lesson of a course and it will appear here."],
    Favorites: ["No favorite courses yet.", "Tap the heart on a course to keep it here."],
  };

  return (
    <div className="flex flex-1 flex-col gap-6 font-inter">
      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-qcm-line/20 dark:border-white/10">
        <div className="flex gap-6 overflow-x-auto sm:gap-8" role="tablist" aria-label={tUi("Course filters")}>
          {courseFilters.map((f) => {
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f)}
                className={cn(
                  "whitespace-nowrap border-b-2 pb-[18px] text-sm font-medium tracking-wide transition-colors",
                  active
                    ? "border-qcm-blue text-qcm-blue"
                    : "border-transparent text-qcm-muted hover:text-qcm-ink dark:text-foreground/70"
                )}
              >
                <T>{f}</T>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2 pb-4">
          <label htmlFor="course-sort" className="text-xs font-semibold text-qcm-muted dark:text-foreground/70">
            <T>Sort by:</T>
          </label>
          <select
            id="course-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="cursor-pointer rounded-md bg-transparent py-1 text-sm font-medium tracking-wide text-qcm-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qcm-blue dark:text-foreground"
          >
            <option value="recent" className="text-black">{tUi("Recent activity")}</option>
            <option value="title" className="text-black">{tUi("Title A–Z")}</option>
            <option value="progress" className="text-black">{tUi("Progress")}</option>
          </select>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          <T>{error}</T>
        </p>
      )}

      {/* Grid */}
      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15" data-testid="empty-state">
          <p className="text-base font-medium text-foreground"><T>{emptyText[filter][0]}</T></p>
          <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/60"><T>{emptyText[filter][1]}</T></p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          {visible.map((course) => (
            <Card key={course.id} course={course} canFavorite={real} onToggleFavorite={toggleFavorite} />
          ))}
        </div>
      )}
    </div>
  );
}
