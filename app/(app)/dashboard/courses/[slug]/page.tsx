import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { RealCourseDetail } from "@/components/dashboard/courses/real-course-detail";
import { requireUser } from "@/lib/supabase/auth";
import { getCourseBySlug } from "@/lib/courses-loader";
import { isEnrolled } from "@/lib/enrollment-loader";
import { getCompletedLessonIds } from "@/lib/course-progress";
import { buyerCount } from "@/lib/buyer-counts";
import { adminDb, methodsOf, resolveCoursePayee, PAYMENT_WAYS } from "@/lib/manual-payments";

export const metadata: Metadata = { title: "Course — Bimaristan" };

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requireUser();
  const { slug } = await params;
  const course = await getCourseBySlug(slug);
  if (!course) notFound();

  const [enrolled, buyers] = await Promise.all([isEnrolled(user.id, course.id), buyerCount("course", course.id)]);

  const completedIds = enrolled ? await getCompletedLessonIds(course.id) : [];

  // How this course can be paid (set by the instructor) and whether BaridiMob / CCP is possible.
  const db = adminDb();
  const { data: payRow } = await db.from("courses").select("instructor_id, payment_methods").eq("id", course.id).maybeSingle();
  const pr = payRow as { instructor_id: string | null; payment_methods: string[] | null } | null;
  const ways: string[] = pr?.payment_methods ?? [...PAYMENT_WAYS];
  const manualMethods =
    !enrolled && course.price > 0 && ways.includes("manual")
      ? methodsOf((await resolveCoursePayee(pr?.instructor_id ?? null))?.account ?? null)
      : [];
  let openPaymentId: string | null = null;
  if (!enrolled) {
    const { data: open } = await db
      .from("manual_payments")
      .select("id")
      .eq("student_id", user.id)
      .eq("course_id", course.id)
      .in("status", ["awaiting_proof", "submitted"])
      .limit(1);
    openPaymentId = ((open ?? []) as { id: string }[])[0]?.id ?? null;
  }

  const sections = course.sections.map((s) => ({
    id: s.id,
    title: s.title,
    lessons: (s.course_lessons ?? [])
      .slice()
      .sort((a, b) => Number(a.is_free_preview) - Number(b.is_free_preview))
      .map((l) => ({ id: l.id, title: l.title, isFreePreview: l.is_free_preview })),
  }));

  return (
    <DashboardShell title={course.title}>
      <RealCourseDetail
        course={{
          id: course.id,
          slug: course.slug,
          title: course.title,
          description: course.description,
          price: course.price,
          originalPrice: course.originalPrice,
          discountPercent: course.discountPercent,
          thumbnailUrl: course.thumbnailUrl,
          telegramUrl: course.telegramUrl,
          examDurationDays: course.examDurationDays,
          priceExam: course.priceExam,
          priceYearly: course.priceYearly,
          priceLifetime: course.priceLifetime,
          category: course.category,
          instructorName: course.instructorName,
          sections,
        }}
        enrolled={enrolled}
        buyers={buyers}
        payment={{ slickpay: ways.includes("slickpay"), wallet: ways.includes("wallet"), manual: manualMethods, openPaymentId }}
        completedIds={completedIds}
      />
    </DashboardShell>
  );
}
