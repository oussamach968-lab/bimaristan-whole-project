"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FileText, Film, Pencil, Plus, Trash2, Type } from "lucide-react";

import { cn } from "@/lib/utils";
import type { CurriculumSection } from "@/lib/instructor-loader";
import { addSection, deleteSection, addLesson, deleteLesson } from "./actions";

export type LessonMaterials = Record<string, { video: boolean; text: boolean; files: number; quiz: number }>;

export function CurriculumBuilder({
  courseId,
  sections,
  materials,
}: {
  courseId: string;
  sections: CurriculumSection[];
  materials: LessonMaterials;
}) {
  const router = useRouter();
  const [newSection, setNewSection] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function createSection() {
    if (!newSection.trim()) return;
    const fd = new FormData();
    fd.set("title", newSection);
    setError(null);
    startTransition(async () => {
      const res = await addSection(courseId, fd);
      if (!res.ok) setError(res.error);
      else {
        setNewSection("");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      {sections.length === 0 && (
        <p className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
          No sections yet. Add your first section below.
        </p>
      )}

      {sections.map((section, i) => (
        <SectionBlock key={section.id} courseId={courseId} section={section} index={i} materials={materials} />
      ))}

      {/* Add section */}
      <div className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10">
        <p className="text-sm font-semibold text-foreground">Add a section</p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <input
            value={newSection}
            onChange={(e) => setNewSection(e.target.value)}
            placeholder="e.g., Introduction"
            className="h-11 flex-1 rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
          />
          <button
            onClick={createSection}
            disabled={pending}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-qcm-blue px-5 text-sm font-medium text-white hover:bg-qcm-blue/90 disabled:opacity-60"
          >
            <Plus className="size-4" /> Add section
          </button>
        </div>
        {error && <p className="mt-2 text-sm font-medium text-destructive">{error}</p>}
      </div>
    </div>
  );
}

function SectionBlock({
  courseId,
  section,
  index,
  materials,
}: {
  courseId: string;
  section: CurriculumSection;
  index: number;
  materials: LessonMaterials;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="rounded-xl border border-qcm-line bg-card dark:border-white/10">
      <div className="flex items-center justify-between border-b border-qcm-line p-4 dark:border-white/10">
        <p className="font-semibold text-foreground">
          Section {index + 1}: {section.title}
        </p>
        <button
          onClick={() => {
            if (!window.confirm(`Delete the section "${section.title}" and all its lessons?`)) return;
            startTransition(async () => {
              await deleteSection(courseId, section.id);
              router.refresh();
            });
          }}
          disabled={pending}
          aria-label="Delete section"
          className="text-qcm-muted hover:text-destructive dark:text-muted-foreground"
        >
          <Trash2 className="size-4" />
        </button>
      </div>

      {/* Lessons */}
      <div className="divide-y divide-qcm-line dark:divide-white/10">
        {section.lessons.map((lesson) => {
          const m = materials[lesson.id] ?? { video: false, text: false, files: 0, quiz: 0 };
          const bits = [
            m.video ? "Video" : null,
            m.text ? "Text" : null,
            m.files ? `${m.files} PDF${m.files === 1 ? "" : "s"}` : null,
            m.quiz ? `Quiz (${m.quiz})` : null,
          ].filter(Boolean);
          const Icon = m.video ? Film : m.files ? FileText : Type;
          return (
            <div key={lesson.id} className="flex items-center justify-between gap-3 p-4" data-testid="curriculum-lesson">
              <div className="flex min-w-0 items-center gap-3">
                <Icon className="size-4 shrink-0 text-qcm-blue" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{lesson.title}</p>
                  <p className="text-xs text-qcm-muted dark:text-foreground/60" data-testid="lesson-materials">
                    {bits.length ? bits.join(" · ") : "Empty: add a video, text, PDFs or a quiz"}
                    {lesson.isFreePreview ? " · free preview" : ""}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <Link
                  href={`/dashboard/instructor/courses/${courseId}/curriculum/lesson/${lesson.id}`}
                  data-testid="edit-lesson"
                  className="inline-flex items-center gap-1 rounded-lg border border-qcm-line px-3 py-1.5 text-xs font-semibold text-qcm-blue hover:bg-qcm-tintbg dark:border-white/15 dark:hover:bg-white/5"
                >
                  <Pencil className="size-3.5" aria-hidden /> Edit content
                </Link>
                <button
                  onClick={() => {
                    if (!window.confirm(`Delete the lesson "${lesson.title}" with its files and quiz?`)) return;
                    startTransition(async () => {
                      await deleteLesson(courseId, lesson.id);
                      router.refresh();
                    });
                  }}
                  aria-label="Delete lesson"
                  className="text-qcm-muted hover:text-red-600 dark:text-muted-foreground"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          );
        })}
        {section.lessons.length === 0 && (
          <p className="p-4 text-sm text-qcm-muted dark:text-foreground/60">No lessons yet.</p>
        )}
      </div>

      <AddLessonForm courseId={courseId} sectionId={section.id} />
    </div>
  );
}

function AddLessonForm({ courseId, sectionId }: { courseId: string; sectionId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [isFreePreview, setIsFreePreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await addLesson(courseId, sectionId, { title, videoUrl, isFreePreview });
      if (!res.ok) setError(res.error);
      else if (res.id) router.push(`/dashboard/instructor/courses/${courseId}/curriculum/lesson/${res.id}`);
      else router.refresh();
    });
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        data-testid="add-lesson-open"
        className="flex w-full items-center gap-1.5 p-4 text-sm font-medium text-qcm-blue hover:bg-qcm-tintbg dark:hover:bg-white/5"
      >
        <Plus className="size-4" /> Add lesson
      </button>
    );
  }

  return (
    <div className="border-t border-qcm-line p-4 dark:border-white/10">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Lesson title"
        data-testid="new-lesson-title"
        className="h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
      />
      <input
        value={videoUrl}
        onChange={(e) => setVideoUrl(e.target.value)}
        placeholder="Video link (optional): Bunny Stream, YouTube or Vimeo"
        className="mt-3 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
      />
      <p className="mt-2 text-xs text-qcm-muted dark:text-muted-foreground">
        After adding it you can put the text, PDF files and a quiz in the same lesson.
      </p>

      <label className="mt-3 flex items-center gap-2 text-sm text-foreground">
        <input type="checkbox" checked={isFreePreview} onChange={(e) => setIsFreePreview(e.target.checked)} />
        Free preview (visible without enrolling)
      </label>

      {error && <p className="mt-2 text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}

      <div className="mt-3 flex gap-2">
        <button
          onClick={submit}
          disabled={pending}
          data-testid="new-lesson-add"
          className="rounded-lg bg-qcm-blue px-5 py-2 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
        >
          {pending ? "Adding…" : "Add lesson"}
        </button>
        <button
          onClick={() => setOpen(false)}
          className="rounded-lg border border-qcm-line px-5 py-2 text-sm font-medium text-foreground dark:border-white/15"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
