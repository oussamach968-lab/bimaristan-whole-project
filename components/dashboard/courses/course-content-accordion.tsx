"use client";

import { useState } from "react";
import { Check, ChevronDown, Lock, PlayCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  courseContent,
  type PreviewLesson,
  type PreviewModule,
} from "@/lib/courses-data";

import { T } from "@/components/i18n/lang-provider";
function LessonRow({ lesson, current }: { lesson: PreviewLesson; current: boolean }) {
  if (lesson.state === "playing") {
    return (
      <div className="flex items-center gap-2 rounded-lg border-l-4 border-qcm-blue bg-[#d3e4fe] py-2 pl-3 pr-2 dark:bg-qcm-blue/20">
        <PlayCircle className="size-3.5 shrink-0 text-qcm-blue" strokeWidth={2} aria-hidden />
        <span className="flex-1 text-sm font-semibold tracking-wide text-qcm-blue">
          <T>{lesson.label}</T>
        </span>
        <span className="text-[10px] font-bold text-qcm-blue"><T>PLAYING</T></span>
      </div>
    );
  }

  const Icon = lesson.state === "done" ? Check : Lock;
  return (
    <div className={cn("flex items-center gap-2 rounded-lg p-2", current && "opacity-100")}>
      <Icon
        className={cn(
          "size-3.5 shrink-0",
          lesson.state === "done" ? "text-qcm-blue" : "text-qcm-muted dark:text-muted-foreground"
        )}
        strokeWidth={2}
        aria-hidden
      />
      <span className="text-sm text-qcm-muted dark:text-foreground/70">
        <T>{lesson.label}</T>
      </span>
    </div>
  );
}

function ModuleBlock({ module }: { module: PreviewModule }) {
  const [open, setOpen] = useState(module.state === "current");
  const locked = module.state === "locked";

  return (
    <div
      className={cn(
        "border-t border-qcm-line first:border-t-0 dark:border-white/10",
        module.state === "current" && "bg-[#dce9ff]/50 dark:bg-qcm-blue/10",
        locked && "opacity-40"
      )}
    >
      <button
        type="button"
        onClick={() => !locked && setOpen((o) => !o)}
        disabled={locked}
        className="flex w-full items-center justify-between gap-2 px-4 py-4 text-left"
      >
        <div>
          <p
            className={cn(
              "text-xs font-semibold uppercase",
              module.state === "current" ? "text-qcm-blue" : "text-qcm-muted dark:text-foreground/60"
            )}
          >
            <T>{module.eyebrow}</T>
          </p>
          <p
            className={cn(
              "text-sm tracking-wide text-qcm-ink dark:text-foreground",
              module.state === "current" ? "font-bold" : "font-medium"
            )}
          >
            <T>{module.title}</T>
          </p>
        </div>
        {locked ? (
          <Lock className="size-4 shrink-0 text-qcm-muted dark:text-muted-foreground" aria-hidden />
        ) : (
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-qcm-muted transition-transform dark:text-muted-foreground",
              open && "rotate-180"
            )}
            aria-hidden
          />
        )}
      </button>

      {open && module.lessons.length > 0 && (
        <div className="flex flex-col gap-1 px-4 pb-4">
          {module.lessons.map((l) => (
            <LessonRow key={l.id} lesson={l} current={module.state === "current"} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Figma node 93:2390 — right-side "Course Content" accordion. */
export function CourseContentAccordion() {
  return (
    <aside className="flex flex-col font-inter lg:h-full lg:border-l lg:border-qcm-line lg:bg-qcm-tintbg dark:lg:border-white/10 dark:lg:bg-white/[0.03]">
      <div className="border-b border-qcm-line px-6 pb-6 pt-6 dark:border-white/10">
        <h3 className="text-xl font-semibold text-qcm-ink dark:text-foreground">
          <T>Course Content</T>
        </h3>
        <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/70">
          {courseContent.lessons} <T>Lessons • </T><T>{courseContent.total}</T>
        </p>
      </div>

      <div className="flex flex-col">
        {courseContent.modules.map((m) => (
          <ModuleBlock key={m.id} module={m} />
        ))}
      </div>
    </aside>
  );
}
