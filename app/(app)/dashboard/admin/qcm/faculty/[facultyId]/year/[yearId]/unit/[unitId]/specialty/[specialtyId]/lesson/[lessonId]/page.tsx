import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import {
  getFaculty, getYear, getUnit, getSpecialty, getLesson, getQuestions,
} from "@/lib/qcm-admin-loader";
import { getExamYearsForLesson } from "@/app/(app)/dashboard/admin/qcm/actions";
import { Crumbs } from "@/app/(app)/dashboard/admin/qcm/ui";
import { QuestionEditor } from "./question-editor";
import { BulkImport } from "./bulk-import";
import { EditableQuestion } from "./editable-question";

export const metadata: Metadata = { title: "Lesson — QCM Content" };

export default async function LessonPage({
  params,
}: {
  params: Promise<{
    facultyId: string; yearId: string; unitId: string; specialtyId: string; lessonId: string;
  }>;
}) {
  await requireRole(["super_admin", "admin", "mod"]);
  const { facultyId, yearId, unitId, specialtyId, lessonId } = await params;
  const [faculty, year, unit, specialty, lesson] = await Promise.all([
    getFaculty(facultyId), getYear(yearId), getUnit(unitId),
    getSpecialty(specialtyId), getLesson(lessonId),
  ]);
  if (!faculty || !year || !unit || !specialty || !lesson) notFound();

  const [questions, examYears] = await Promise.all([
    getQuestions(lessonId),
    getExamYearsForLesson(lessonId),
  ]);

  const fq = `/dashboard/admin/qcm/faculty/${facultyId}`;
  const base = `${fq}/year/${yearId}/unit/${unitId}`;

  // Group questions by exam year (newest first), then ungrouped at end.
  const grouped = new Map<string, typeof questions>();
  const ungrouped: typeof questions = [];

  for (const q of questions) {
    if (q.examYear) {
      if (!grouped.has(q.examYear)) grouped.set(q.examYear, []);
      grouped.get(q.examYear)!.push(q);
    } else {
      ungrouped.push(q);
    }
  }

  // Sort year keys newest first.
  const sortedYears = [...grouped.keys()].sort((a, b) => b.localeCompare(a));
  // Within each year: regular first, then rattrapage.
  const sessionOrder = (s: string | null) => (s === "rattrapage" ? 1 : 0);
  for (const yr of sortedYears) {
    grouped.get(yr)!.sort((a, b) => sessionOrder(a.sessionType) - sessionOrder(b.sessionType));
  }

  let globalIndex = 0;

  return (
    <DashboardShell title="QCM Content">
      <Crumbs
        trail={[
          { label: "QCM Content", href: "/dashboard/admin/qcm" },
          { label: faculty.name, href: fq },
          { label: year.label, href: `${fq}/year/${yearId}` },
          { label: unit.title, href: base },
          { label: specialty.title, href: `${base}/specialty/${specialtyId}` },
          { label: lesson.title },
        ]}
      />
      <BulkImport
        unitId={unitId}
        specialtyId={specialtyId}
        lessonId={lessonId}
        existingExamYears={examYears}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)]">
        <div>
          <h2 className="mb-3 text-lg font-semibold text-foreground">
            Questions in {lesson.title} ({questions.length})
          </h2>
          {questions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
              No questions yet. Add your first one →
            </p>
          ) : (
            <div className="flex flex-col gap-6">
              {sortedYears.map((yr) => (
                <section key={yr}>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="rounded-full bg-qcm-blue/10 px-3 py-1 text-xs font-bold text-qcm-blue">
                      {yr}
                    </span>
                    <span className="text-xs text-qcm-muted dark:text-muted-foreground">{grouped.get(yr)!.length} questions</span>
                  </div>
                  <ol className="flex flex-col gap-2">
                    {grouped.get(yr)!.map((q) => {
                      const idx = globalIndex++;
                      return (
                        <li key={q.id}>
                          <EditableQuestion q={q} index={idx} />
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
              {ungrouped.length > 0 && (
                <section>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="rounded-full bg-black/5 px-3 py-1 text-xs font-bold text-qcm-muted dark:bg-white/10 dark:text-muted-foreground">
                      No year
                    </span>
                    <span className="text-xs text-qcm-muted dark:text-muted-foreground">{ungrouped.length} questions</span>
                  </div>
                  <ol className="flex flex-col gap-2">
                    {ungrouped.map((q) => {
                      const idx = globalIndex++;
                      return (
                        <li key={q.id}>
                          <EditableQuestion q={q} index={idx} />
                        </li>
                      );
                    })}
                  </ol>
                </section>
              )}
            </div>
          )}
        </div>
        <QuestionEditor
          unitId={unitId}
          specialtyId={specialtyId}
          lessonId={lessonId}
          existingExamYears={examYears}
        />
      </div>
    </DashboardShell>
  );
}
