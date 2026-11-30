"use client";

import Link from "next/link";
import { Play, BookOpen } from "lucide-react";

import type { ContinueCourse } from "@/lib/courses-loader";

import { T, useT } from "@/components/i18n/lang-provider";
/**
 * Figma node 46:187 — #131B2E feature card. Wired to the student's most recent
 * enrolled course with real progress (lessons marked complete) and resumes into the player.
 */
export function ContinueLearning({ course }: { course: ContinueCourse | null }) {
  const tUi = useT();
  if (!course) {
    return (
      <section
        aria-label={tUi("Continue learning")}
        className="overflow-hidden rounded-card bg-dark-card p-7 sm:p-10 lg:p-12"
      >
        <h3 className="max-w-[576px] text-[28px] font-semibold leading-tight text-white sm:text-[40px]">
          <T>You&apos;re not enrolled in a course yet</T>
        </h3>
        <p className="mt-5 max-w-[576px] text-base font-light text-white/80 sm:text-xl">
          <T>Explore the catalog and enroll to start learning.</T>
        </p>
        <Link
          href="/dashboard/explore"
          className="mt-8 inline-flex h-[38px] items-center gap-2 rounded-[5px] bg-white px-5 text-sm font-medium text-black transition-colors hover:bg-white/90"
        >
          <BookOpen className="size-5" aria-hidden />
          <T>Browse courses</T>
        </Link>
      </section>
    );
  }

  return (
    <section
      aria-label={tUi("Continue learning")}
      className="overflow-hidden rounded-card bg-dark-card p-7 sm:p-10 lg:p-12"
    >
      <span className="inline-flex h-[22px] items-center rounded-[5px] bg-primary px-2.5 text-xs font-bold text-white">
        <T>{course.category}</T>
      </span>

      <h3 className="mt-6 max-w-[576px] text-[28px] font-semibold leading-tight text-white sm:text-[40px] lg:text-cta">
        <T>{course.title}</T>
      </h3>

      <p className="mt-5 max-w-[576px] text-base font-light text-white sm:text-xl">
        <T>{course.instructorName ? `${course.instructorName} • ` : ""}</T>
        {course.lessonsTotal} {course.lessonsTotal === 1 ? <T>{"lesson"}</T> : <T>{"lessons"}</T>}
      </p>

      {course.progress && course.progress.total > 0 && (
        <div className="mt-5 max-w-[576px]" data-testid="dash-progress">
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
            <div className="h-full rounded-full bg-primary" style={{ width: `${course.progress.percent}%` }} />
          </div>
        </div>
      )}

      <Link
        href={course.href}
        className="mt-8 inline-flex h-[38px] items-center gap-2 rounded-[5px] bg-white px-5 text-sm font-medium text-black transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <Play className="size-5 fill-current" strokeWidth={0} aria-hidden />
        {course.progress?.isComplete ? <T>{"Review course"}</T> : <T>{"Resume Lesson"}</T>}
      </Link>
    </section>
  );
}
