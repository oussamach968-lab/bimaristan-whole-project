"use client";

import Link from "next/link";
import { ListChecks, Play, BookOpen } from "lucide-react";

import type { ContinueCourse } from "@/lib/courses-loader";

import { T, useT } from "@/components/i18n/lang-provider";
/** Figma node 94:3192 — black "Continue Learning" hero, wired to real data.
 *  Progress is real (lessons the student marked complete). */
export function ContinueLearningHero({ course }: { course: ContinueCourse | null }) {
  const tUi = useT();
  if (!course) {
    return (
      <section className="relative overflow-hidden rounded-3xl bg-black p-8 font-inter lg:p-12">
        <div className="pointer-events-none absolute inset-0 opacity-10" aria-hidden>
          <div className="absolute -right-20 -top-20 size-96 rounded-full bg-qcm-blue blur-3xl" />
        </div>
        <div className="relative">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-white sm:text-[32px]">
            <T>No active course yet</T>
          </h1>
          <p className="mt-2 text-base text-white/70">
            <T>Enroll in a course to start learning and it&apos;ll show up here.</T>
          </p>
          <Link
            href="/dashboard/explore"
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-qcm-blue px-8 py-4 text-base font-semibold text-white transition-colors hover:bg-qcm-blue/90"
          >
            <BookOpen className="size-4" aria-hidden />
            <T>Browse courses</T>
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="relative flex flex-col gap-12 overflow-hidden rounded-3xl bg-black p-8 font-inter lg:flex-row lg:items-center lg:p-12">
      <div className="pointer-events-none absolute inset-0 opacity-10" aria-hidden>
        <div className="absolute -right-20 -top-20 size-96 rounded-full bg-qcm-blue blur-3xl" />
        <div className="absolute -bottom-20 -left-20 size-80 rounded-full bg-qcm-blue blur-3xl" />
      </div>

      {/* Left: text */}
      <div className="relative flex flex-1 flex-col items-start gap-2">
        <span className="rounded-full border border-qcm-blue/30 bg-qcm-blue/20 px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-qcm-blue">
          <T>{course.category}</T>
        </span>
        <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-white sm:text-[32px]">
          <T>{course.title}</T>
        </h1>
        <p className="text-base text-white/70">
          <T>{course.instructorName ? `${course.instructorName} • ` : ""}</T>
          {course.lessonsTotal} {course.lessonsTotal === 1 ? <T>{"lesson"}</T> : <T>{"lessons"}</T>}
        </p>

        {course.progress && course.progress.total > 0 && (
          <div className="mt-3 w-full sm:max-w-xs" data-testid="hero-progress">
            <div className="flex items-center justify-between text-sm text-white/80">
              <span>
                {course.progress.completed} <T>of </T>{course.progress.total} <T>lessons</T>
              </span>
              <span className="font-semibold text-white">{course.progress.percent}%</span>
            </div>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-white/15"
              role="progressbar"
              aria-valuenow={course.progress.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={tUi("Course progress")}
            >
              <div className="h-full rounded-full bg-qcm-blue" style={{ width: `${course.progress.percent}%` }} />
            </div>
            {course.progress.nextLessonTitle && !course.progress.isComplete && (
              <p className="mt-2 truncate text-sm text-white/60"><T>Next: </T><T>{course.progress.nextLessonTitle}</T></p>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 flex w-full flex-col gap-4 sm:max-w-xs">
          <Link
            href={course.href}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-qcm-blue px-8 py-4 text-xl font-semibold text-white transition-colors hover:bg-qcm-blue/90"
          >
            <Play className="size-4 fill-current" strokeWidth={0} aria-hidden />
            {course.progress?.isComplete ? <T>{"Review course"}</T> : <T>{"Resume Lesson"}</T>}
          </Link>
          <Link
            href={`/dashboard/courses/${course.slug}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-8 py-4 text-sm font-medium text-white transition-colors hover:bg-white/10"
          >
            <ListChecks className="size-4" aria-hidden />
            <T>Course Outline</T>
          </Link>
        </div>
      </div>

      {/* Right: thumbnail (real image or gradient placeholder) */}
      <Link
        href={course.href}
        className="group relative aspect-video flex-1 overflow-hidden rounded-2xl bg-gradient-to-br from-qcm-blue/40 to-black shadow-[0px_25px_50px_-12px_rgba(0,0,0,0.25)]"
      >
        {course.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={course.image}
            alt={course.title}
            className="absolute inset-0 size-full object-cover"
          />
        )}
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/80 to-transparent">
          <span className="flex size-16 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm transition-transform group-hover:scale-110">
            <Play className="size-6 fill-white text-white" strokeWidth={0} aria-hidden />
          </span>
        </div>
      </Link>
    </section>
  );
}
