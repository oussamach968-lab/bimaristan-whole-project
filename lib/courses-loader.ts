import { createClient } from "@/lib/supabase/server";
import type { CourseCard } from "@/lib/courses-data";
import type { IndividualCourse } from "@/lib/explore-data";
import { effectivePrice, formatDZD } from "@/lib/pricing";
import { getProgressByCourse } from "@/lib/course-progress";

type CourseRow = {
  id: string;
  title: string;
  slug: string | null;
  description: string | null;
  price: number | null;
  thumbnail_url: string | null;
  category_id: string | null;
  status?: string | null;
  categories?: { name: string | null } | null;
  instructor?: { full_name: string | null } | null;
};

const FALLBACK_IMG = "/images/course-neurology.jpg";

/**
 * Courses the signed-in student is enrolled in (My Courses grid).
 * Returns [] when the student has no enrollments yet.
 */
export async function getMyCourses(userId: string): Promise<CourseCard[]> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("enrollments")
    .select(
      `course_id, created_at,
       courses:course_id (
         id, title, slug, description, thumbnail_url, status,
         categories:category_id ( name ),
         instructor:instructor_id ( full_name )
       )`
    )
    .eq("student_id", userId)
    .eq("status", "active");

  const rows = (data ?? []) as unknown as {
    created_at: string | null;
    courses: CourseRow | null;
  }[];

  // Real progress per course (empty until SQL 0041 is installed: then 0%).
  const progress = await getProgressByCourse();

  const seen = new Set<string>();
  const cards: CourseCard[] = [];
  for (const r of rows) {
    const c = r.courses;
    if (!c || c.status === "archived" || seen.has(c.id)) continue;
    seen.add(c.id);
    const p = progress.get(c.id);
    cards.push({
      id: c.id,
      slug: c.slug ?? c.id,
      category: c.categories?.name ?? "Course",
      title: c.title,
      instructor: c.instructor?.full_name ?? "",
      nextLesson: !p || p.total === 0
        ? "Continue where you left off"
        : p.isComplete
        ? "Course completed"
        : p.nextLessonTitle ?? "Continue where you left off",
      progress: p?.percent ?? 0,
      image: c.thumbnail_url || FALLBACK_IMG,
      completedLessons: p?.completed ?? 0,
      totalLessons: p?.total ?? 0,
      completed: p?.isComplete ?? false,
      favorite: p?.favorite ?? false,
      lastActivityAt: p?.lastActivity ?? r.created_at ?? null,
    });
  }
  return cards;
}

/**
 * All published courses for the Explore marketplace.
 * RLS already restricts this to status = 'published'.
 */
export async function getPublishedCourses(): Promise<IndividualCourse[]> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("courses")
    .select(
      `id, title, slug, description, price, price_exam, price_yearly, price_lifetime, thumbnail_url, study_year,
       boost_rank, discount_percent, discount_until, exam_duration_days,
       categories:category_id ( name ),
       instructor:instructor_id ( full_name )`
    )
    .eq("status", "published")
    .order("boost_rank", { ascending: false })
    .order("published_at", { ascending: false });

  const rows = (data ?? []) as unknown as (CourseRow & {
    study_year: string | null;
    boost_rank: number | null;
    discount_percent: number | null;
    discount_until: string | null;
  })[];

  return rows.map((c) => {
    const ep = effectivePrice(c.price, c.discount_percent, c.discount_until);
    return {
      id: c.id,
      category: c.categories?.name ?? "Course",
      year: c.study_year ?? null,
      title: c.title,
      description: c.description ?? "",
      price: formatDZD(ep.finalDZD),
      originalPrice: ep.discountActive ? formatDZD(ep.originalDZD) : undefined,
      discountPercent: ep.discountActive ? ep.percent : undefined,
      image: c.thumbnail_url || "",
      slug: c.slug ?? c.id,
      instructorName: c.instructor?.full_name ?? null,
      examDurationDays: (c as unknown as { exam_duration_days?: number | null }).exam_duration_days ?? null,
      priceExam: (c as unknown as { price_exam?: number | null }).price_exam ?? null,
      priceYearly: (c as unknown as { price_yearly?: number | null }).price_yearly ?? null,
      priceLifetime: (c as unknown as { price_lifetime?: number | null }).price_lifetime ?? null,
    };
  });
}

/**
 * A single published course by slug (the detail / sales page).
 * Returns null if not found or not published (RLS also enforces this).
 */
export async function getCourseBySlug(slug: string) {
  const supabase = await createClient();

  const { data } = await supabase
    .from("courses")
    .select(
      `id, title, slug, description, price, price_exam, price_yearly, price_lifetime, thumbnail_url, telegram_url, language,
       discount_percent, discount_until, exam_duration_days,
       categories:category_id ( name ),
       instructor:instructor_id ( full_name )`
    )
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (!data) return null;

  const row = data as unknown as {
    id: string;
    title: string;
    slug: string | null;
    description: string | null;
    price: number | null;
    discount_percent: number | null;
    discount_until: string | null;
    thumbnail_url: string | null;
    telegram_url: string | null;
    categories?: { name: string | null } | null;
    instructor?: { full_name: string | null } | null;
  };

  // sections + lessons for the curriculum
  const { data: sections } = await supabase
    .from("course_sections")
    .select("id, title, sort_order, course_lessons(id, title, duration_seconds, is_free_preview, sort_order)")
    .eq("course_id", row.id)
    .order("sort_order", { ascending: true });

  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    description: row.description ?? "",
    price: effectivePrice(row.price, row.discount_percent, row.discount_until).finalDZD,
    originalPrice: effectivePrice(row.price, row.discount_percent, row.discount_until).discountActive
      ? effectivePrice(row.price, row.discount_percent, row.discount_until).originalDZD
      : null,
    discountPercent: effectivePrice(row.price, row.discount_percent, row.discount_until).discountActive
      ? effectivePrice(row.price, row.discount_percent, row.discount_until).percent
      : null,
    thumbnailUrl: row.thumbnail_url,
    telegramUrl: row.telegram_url,
    examDurationDays: (row as unknown as { exam_duration_days?: number | null }).exam_duration_days ?? null,
    priceExam: (row as unknown as { price_exam?: number | null }).price_exam ?? null,
    priceYearly: (row as unknown as { price_yearly?: number | null }).price_yearly ?? null,
    priceLifetime: (row as unknown as { price_lifetime?: number | null }).price_lifetime ?? null,
    category: row.categories?.name ?? null,
    instructorName: row.instructor?.full_name ?? null,
    sections: (sections ?? []) as unknown as {
      id: string;
      title: string;
      course_lessons: {
        id: string;
        title: string;
        duration_seconds: number | null;
        is_free_preview: boolean;
      }[];
    }[],
  };
}

/* ----------------------- Continue learning (real) ------------------------- */

export type ContinueCourse = {
  courseId: string;
  title: string;
  slug: string;
  category: string;
  instructorName: string | null;
  image: string | null;
  lessonsTotal: number;
  href: string;
  /** Real progress; null until SQL 0041 is installed. */
  progress: { completed: number; total: number; percent: number; isComplete: boolean; nextLessonTitle: string | null } | null;
};

/**
 * The student's most recently enrolled (active) course, for the "Continue
 * learning" cards. NOTE: there is no lesson-completion tracking in the schema,
 * so we intentionally do NOT fabricate a progress %. We surface the real course
 * + total lessons and link to the player to resume.
 */
export async function getContinueLearning(
  userId: string
): Promise<ContinueCourse | null> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("enrollments")
    .select(
      `course_id, created_at,
       courses:course_id (
         id, title, slug, thumbnail_url, instructor_id,
         categories:category_id ( name )
       )`
    )
    .eq("student_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: false });

  type CRow = {
    id: string;
    title: string;
    slug: string | null;
    thumbnail_url: string | null;
    instructor_id: string | null;
    categories: { name: string } | null;
  };
  const rows = ((data ?? []) as unknown as { created_at: string | null; courses: CRow | null }[]).filter(
    (r) => r.courses
  );
  if (!rows.length) return null;

  // Pick the course to resume: the most recently active one that is not finished.
  // Without progress data (SQL 0041 not installed) this is the newest enrollment, as before.
  const progress = await getProgressByCourse();
  const stamp = (r: { created_at: string | null; courses: CRow | null }) =>
    Date.parse(progress.get(r.courses!.id)?.lastActivity ?? r.created_at ?? "") || 0;
  const open = rows.filter((r) => !progress.get(r.courses!.id)?.isComplete);
  const pool = open.length ? open : rows;
  const row = [...pool].sort((x, y) => stamp(y) - stamp(x))[0];
  const c = row.courses!;
  const p = progress.get(c.id);

  // Real lesson count: lessons under this course's sections.
  let lessonsTotal = p?.total ?? 0;
  if (!p) {
    const { data: secs } = await supabase
      .from("course_sections")
      .select("id")
      .eq("course_id", c.id);
    const sectionIds = ((secs ?? []) as unknown as { id: string }[]).map((s) => s.id);
    if (sectionIds.length) {
      const { count } = await supabase
        .from("course_lessons")
        .select("id", { count: "exact", head: true })
        .in("section_id", sectionIds);
      lessonsTotal = count ?? 0;
    }
  }

  // Instructor display name (best-effort).
  let instructorName: string | null = null;
  if (c.instructor_id) {
    const { data: u } = await supabase
      .from("users")
      .select("full_name")
      .eq("id", c.instructor_id)
      .maybeSingle();
    instructorName = (u as { full_name: string | null } | null)?.full_name ?? null;
  }

  const slug = c.slug ?? c.id;
  return {
    courseId: c.id,
    title: c.title,
    slug,
    category: c.categories?.name ?? "Course",
    instructorName,
    image: c.thumbnail_url,
    lessonsTotal,
    href: `/dashboard/courses/${slug}/learn`,
    progress: p
      ? {
          completed: p.completed,
          total: p.total,
          percent: p.percent,
          isComplete: p.isComplete,
          nextLessonTitle: p.nextLessonTitle,
        }
      : null,
  };
}

export type MyPack = {
  id: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  courseCount: number;
  price: number;
  priceLabel: string;
};

/**
 * Packs the student has access to — i.e., they are actively enrolled in
 * ALL courses that belong to that pack.
 */
export async function getMyPacks(userId: string): Promise<MyPack[]> {
  const supabase = await createClient();

  // Get all active packs with their courses.
  const { data: packs } = await supabase
    .from("course_packs")
    .select("id, title, description, thumbnail_url, price, course_pack_items(course_id)")
    .eq("is_active", true);

  if (!packs || packs.length === 0) return [];

  const rows = packs as unknown as {
    id: string; title: string; description: string | null; thumbnail_url: string | null;
    price: number | null;
    course_pack_items: { course_id: string }[];
  }[];

  // Get all the student's active enrollments.
  const allCourseIds = Array.from(new Set(rows.flatMap((p) => p.course_pack_items.map((i) => i.course_id))));
  if (allCourseIds.length === 0) return [];

  const { data: enrollments } = await supabase
    .from("enrollments")
    .select("course_id")
    .eq("student_id", userId)
    .eq("status", "active")
    .in("course_id", allCourseIds);

  const enrolledSet = new Set(((enrollments ?? []) as { course_id: string }[]).map((e) => e.course_id));

  // Only return packs where the student has ALL courses enrolled.
  return rows
    .filter((p) => {
      const ids = p.course_pack_items.map((i) => i.course_id);
      return ids.length > 0 && ids.every((id) => enrolledSet.has(id));
    })
    .map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      thumbnailUrl: p.thumbnail_url,
      courseCount: p.course_pack_items.length,
      price: Number(p.price ?? 0),
      priceLabel: `${Number(p.price ?? 0).toLocaleString()} DZD`,
    }));
}
