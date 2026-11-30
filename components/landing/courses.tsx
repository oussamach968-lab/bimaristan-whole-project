"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { CourseCard } from "@/components/landing/course-card";
import { Reveal } from "@/components/shared/motion";
import { courses as mockCourses, type Course } from "@/lib/data";

import { T, useT } from "@/components/i18n/lang-provider";
/**
 * Figma nodes 31:389–31:442 — "Explore Courses" heading, blue
 * "View all courses →" link, and a horizontally scrollable card rail
 * (the Figma frame itself is overflow-x-auto). Real courses when provided.
 */
export function Courses({ courses }: { courses?: Course[] }) {
  const tUi = useT();
  const list = courses && courses.length > 0 ? courses : mockCourses;
  return (
    <section id="courses" className="hairline border-t">
      <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-10 lg:px-20 lg:py-[88px]">
        <Reveal className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-[28px] font-semibold text-ink dark:text-foreground sm:text-section">
            <T>Explore Courses</T>
          </h2>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 pb-2 text-sm text-primary transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <T>View all courses</T>
            <ArrowRight className="size-5" aria-hidden />
          </Link>
        </Reveal>

        {/* Horizontal scroll rail with snap, scrollbar hidden (matches Figma) */}
        <div
          className="no-scrollbar -mx-5 mt-10 flex snap-x snap-mandatory gap-[22px] overflow-x-auto px-5 pb-3 sm:-mx-10 sm:px-10 lg:-mx-20 lg:mt-[68px] lg:px-20"
          role="list"
          aria-label={tUi("Featured courses")}
        >
          {list.map((course, i) => (
            <div role="listitem" key={course.id} className="snap-start">
              <CourseCard course={course} index={i} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
