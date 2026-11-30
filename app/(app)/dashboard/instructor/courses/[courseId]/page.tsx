import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole, getAppUser } from "@/lib/supabase/auth";
import { getInstructorCourse } from "@/lib/instructor-loader";
import { CourseForm } from "../course-form";
import { SubmitReviewButton } from "./submit-review-button";
import { PaymentWaysEditor } from "../payment-ways";
import { PAYMENT_WAYS, adminDb, methodsOf, resolveCoursePayee } from "@/lib/manual-payments";

export const metadata: Metadata = { title: "Edit Course — Bimaristan" };

export default async function EditCoursePage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  await requireRole(["instructor", "super_admin", "admin"]);
  const { courseId } = await params;
  const me = await getAppUser();
  const course = me ? await getInstructorCourse(me.id, courseId) : null;
  if (!course) notFound();

  const isAdmin = me?.role === "super_admin" || me?.role === "admin";

  const { data: payRow } = await adminDb().from("courses").select("instructor_id, payment_methods").eq("id", course.id).maybeSingle();
  const pr = payRow as { instructor_id: string | null; payment_methods: string[] | null } | null;
  const payee = await resolveCoursePayee(pr?.instructor_id ?? me?.id ?? null);
  const hasAccount = methodsOf(payee?.account ?? null).length > 0;

  return (
    <DashboardShell title={course.title} subtitle="Instructor · Edit Course">
      <div className="mx-auto max-w-2xl">
        {course.status === "draft" && course.rejectReason && !isAdmin && (
          <div className="mb-6 rounded-xl border border-destructive/30 bg-destructive/10 p-4">
            <p className="text-sm font-semibold text-destructive">
              Your submission was sent back
            </p>
            <p className="mt-1 text-sm text-foreground">{course.rejectReason}</p>
            <p className="mt-2 text-xs text-qcm-muted dark:text-muted-foreground">
              Make changes and submit for review again.
            </p>
          </div>
        )}
        <div className="mb-6 flex items-center justify-between rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10">
          <div>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">Status</p>
            <p className="font-semibold capitalize text-foreground">
              {course.status.replace("_", " ")}
            </p>
          </div>
          {course.status === "draft" && !isAdmin && (
            <SubmitReviewButton courseId={course.id} />
          )}
        </div>

        <PaymentWaysEditor courseId={course.id} current={pr?.payment_methods ?? [...PAYMENT_WAYS]} hasAccount={hasAccount} />

        <CourseForm
          initial={{
            id: course.id,
            title: course.title,
            description: course.description,
            language: course.language,
            price: course.price,
            studyYear: course.studyYear,
            thumbnailUrl: course.thumbnailUrl,
            telegramUrl: course.telegramUrl,
            examDurationDays: course.examDurationDays,
            priceExam: course.priceExam,
            priceYearly: course.priceYearly,
            priceLifetime: course.priceLifetime,
          }}
        />

        <Link
          href={`/dashboard/instructor/courses/${course.id}/curriculum`}
          className="mt-6 flex items-center justify-between rounded-xl border border-qcm-line bg-card p-4 transition-colors hover:border-qcm-blue dark:border-white/10"
        >
          <div>
            <p className="font-semibold text-foreground">Curriculum</p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60">
              Add sections &amp; lessons (text, PDF, video)
            </p>
          </div>
          <span className="text-sm font-medium text-qcm-blue">Manage →</span>
        </Link>
      </div>
    </DashboardShell>
  );
}
