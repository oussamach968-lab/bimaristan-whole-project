import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ContinueLearningHero } from "@/components/dashboard/courses/continue-learning-hero";
import { CourseGrid } from "@/components/dashboard/courses/course-grid";
import { StudyActivityWidget } from "@/components/dashboard/courses/study-activity-widget";
import { requireUser } from "@/lib/supabase/auth";
import { getMyCourses, getContinueLearning, getMyPacks } from "@/lib/courses-loader";
import { getStudyActivity } from "@/lib/dashboard-widgets-loader";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = {
  title: "My Courses — Bimaristan",
};

/** Figma frame 94:3138 — "My courses" (now reading real enrollments) */
export default async function MyCoursesPage() {
  const user = await requireUser();
  const courses = await getMyCourses(user.id);
  const packs = await getMyPacks(user.id);
  const continueCourse = await getContinueLearning(user.id);
  const studyActivity = await getStudyActivity(user.id);

  return (
    <DashboardShell title="My Courses">
      <div className="flex flex-col gap-12">
        <ContinueLearningHero course={continueCourse} />

        {packs.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold text-foreground"><T>My Packs</T></h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {packs.map((pack) => (
                <a
                  key={pack.id}
                  href={`/dashboard/explore/pack/${pack.id}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-qcm-line bg-card shadow-sm hover:border-qcm-blue dark:border-white/10"
                >
                  {pack.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pack.thumbnailUrl} alt="" className="aspect-[2/1] w-full object-cover" />
                  ) : (
                    <div className="aspect-[2/1] w-full bg-gradient-to-br from-qcm-blue/30 to-qcm-tintbg" />
                  )}
                  <div className="flex flex-1 flex-col gap-1 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-qcm-blue"><T>Pack</T></p>
                    <h3 className="font-semibold text-foreground group-hover:text-qcm-blue"><T>{pack.title}</T></h3>
                    <p className="text-xs text-qcm-muted dark:text-muted-foreground">{pack.courseCount} <T>course</T><T>{pack.courseCount === 1 ? "" : "s"}</T> <T>included</T></p>
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}

        <div className="flex flex-col gap-12 lg:flex-row lg:items-start">
          <CourseGrid courses={courses} />
          <div className="w-full lg:w-[226px] lg:shrink-0">
            <StudyActivityWidget data={studyActivity} />
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
