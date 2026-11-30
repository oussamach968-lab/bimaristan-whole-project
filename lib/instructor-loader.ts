import { createClient, createAdminClient } from "@/lib/supabase/server";

export type InstructorCourse = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  language: string;
  thumbnailUrl: string | null;
  price: number | null;
  status: string;
  sectionCount: number;
  createdAt: string;
};

/** Courses owned by this instructor (instructor_id = them). */
export async function getInstructorCourses(userId: string): Promise<InstructorCourse[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("courses")
    .select("id, title, slug, description, language, thumbnail_url, price, status, created_at")
    .eq("instructor_id", userId)
    .order("created_at", { ascending: false });

  const rows = (data ?? []) as unknown as {
    id: string;
    title: string;
    slug: string;
    description: string | null;
    language: string;
    thumbnail_url: string | null;
    price: number | string | null;
    status: string;
    created_at: string;
  }[];

  const out: InstructorCourse[] = [];
  for (const c of rows) {
    const { count } = await supabase
      .from("course_sections")
      .select("id", { count: "exact", head: true })
      .eq("course_id", c.id);
    out.push({
      id: c.id,
      title: c.title,
      slug: c.slug,
      description: c.description,
      language: c.language,
      thumbnailUrl: c.thumbnail_url,
      price: c.price === null ? null : Number(c.price),
      status: c.status,
      sectionCount: count ?? 0,
      createdAt: c.created_at,
    });
  }
  return out;
}

/** A single course owned by this instructor (for the edit page). */
export async function getInstructorCourse(userId: string, courseId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("courses")
    .select("id, instructor_id, title, slug, description, language, thumbnail_url, telegram_url, exam_duration_days, price_exam, price_yearly, price_lifetime, access_model, price, status, study_year, reject_reason")
    .eq("id", courseId)
    .maybeSingle();
  const c = data as unknown as {
    id: string;
    instructor_id: string;
    title: string;
    slug: string;
    description: string | null;
    language: string;
    thumbnail_url: string | null;
    access_model: string;
    price: number | string | null;
    status: string;
    study_year: string | null;
    reject_reason: string | null;
  } | null;
  if (!c || c.instructor_id !== userId) return null;
  return {
    id: c.id,
    title: c.title,
    slug: c.slug,
    description: c.description,
    language: c.language,
    thumbnailUrl: c.thumbnail_url,
    telegramUrl: (c as unknown as { telegram_url: string | null }).telegram_url,
    examDurationDays: (c as unknown as { exam_duration_days: number | null }).exam_duration_days,
    priceExam: (c as unknown as { price_exam: number | null }).price_exam,
    priceYearly: (c as unknown as { price_yearly: number | null }).price_yearly,
    priceLifetime: (c as unknown as { price_lifetime: number | null }).price_lifetime,
    accessModel: c.access_model,
    price: c.price === null ? null : Number(c.price),
    status: c.status,
    studyYear: c.study_year,
    rejectReason: c.reject_reason,
  };
}

export type PendingCourse = {
  id: string;
  title: string;
  description: string | null;
  studyYear: string | null;
  price: number | null;
  instructorName: string;
  submittedAt: string;
};

/** Courses awaiting review (status = pending_review). Admin/super-admin only.
 *  Uses service-role so it can read across all instructors + join their names. */
export async function getPendingCourses(): Promise<PendingCourse[]> {
  const { createAdminClient } = await import("@/lib/supabase/server");
  const admin = createAdminClient();

  const { data } = await (admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          order: (c: string, o: { ascending: boolean }) => Promise<{ data: unknown }>;
        };
      };
    };
  })
    .from("courses")
    .select("id, title, description, study_year, price, instructor_id, updated_at")
    .eq("status", "pending_review")
    .order("updated_at", { ascending: true });

  const rows = (data ?? []) as {
    id: string;
    title: string;
    description: string | null;
    study_year: string | null;
    price: number | string | null;
    instructor_id: string;
    updated_at: string;
  }[];

  const out: PendingCourse[] = [];
  for (const c of rows) {
    let instructorName = "Instructor";
    const { data: u } = await (admin as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          eq: (k: string, v: string) => {
            maybeSingle: () => Promise<{ data: { full_name: string | null; email: string | null } | null }>;
          };
        };
      };
    })
      .from("users")
      .select("full_name, email")
      .eq("id", c.instructor_id)
      .maybeSingle();
    if (u) instructorName = u.full_name || u.email || "Instructor";

    out.push({
      id: c.id,
      title: c.title,
      description: c.description,
      studyYear: c.study_year,
      price: c.price === null ? null : Number(c.price),
      instructorName,
      submittedAt: c.updated_at,
    });
  }
  return out;
}

/* ----------------------------- Course curriculum -------------------------- */

export type CurriculumLesson = {
  id: string;
  title: string;
  contentType: string; // 'text' | 'pdf' | 'video'
  contentUrl: string | null;
  isFreePreview: boolean;
  sortOrder: number;
};

export type CurriculumSection = {
  id: string;
  title: string;
  sortOrder: number;
  lessons: CurriculumLesson[];
};

/** Full curriculum (sections + their lessons) for a course the user owns. */
export async function getCurriculum(
  userId: string,
  courseId: string
): Promise<{ courseTitle: string; sections: CurriculumSection[] } | null> {
  const supabase = await createClient();

  // Verify ownership first.
  const { data: course } = await supabase
    .from("courses")
    .select("id, title, instructor_id")
    .eq("id", courseId)
    .maybeSingle();
  const c = course as unknown as { id: string; title: string; instructor_id: string } | null;
  if (!c || c.instructor_id !== userId) return null;

  const { data: secRows } = await supabase
    .from("course_sections")
    .select("id, title, sort_order")
    .eq("course_id", courseId)
    .order("sort_order", { ascending: true });

  const sections = (secRows ?? []) as unknown as {
    id: string;
    title: string;
    sort_order: number;
  }[];

  const out: CurriculumSection[] = [];
  for (const s of sections) {
    const { data: lessonRows } = await supabase
      .from("course_lessons")
      .select("id, title, content_type, content_url, is_free_preview, sort_order")
      .eq("section_id", s.id)
      .order("sort_order", { ascending: true });

    const lessons = ((lessonRows ?? []) as unknown as {
      id: string;
      title: string;
      content_type: string;
      content_url: string | null;
      is_free_preview: boolean;
      sort_order: number;
    }[]).map((l) => ({
      id: l.id,
      title: l.title,
      contentType: l.content_type,
      contentUrl: l.content_url,
      isFreePreview: l.is_free_preview,
      sortOrder: l.sort_order,
    }));

    out.push({ id: s.id, title: s.title, sortOrder: s.sort_order, lessons });
  }

  return { courseTitle: c.title, sections: out };
}

/* --------------------------- Earnings (estimate) -------------------------- */

export type CourseEarning = {
  courseId: string;
  title: string;
  price: number;
  sales: number;       // active enrollments via purchase
  estimated: number;   // price * sales (ESTIMATE at current price)
};

export type EarningsSummary = {
  totalEstimated: number;
  totalSales: number;
  perCourse: CourseEarning[];
};

/**
 * Instructor earnings, computed LIVE as current price x number of paid (active)
 * enrollments. This is an ESTIMATE based on the current price, not a settled
 * payout figure (changing a course's price re-computes past sales).
 */
export async function getInstructorEarnings(userId: string): Promise<EarningsSummary> {
  const supabase = await createClient();

  const { data: courseRows } = await supabase
    .from("courses")
    .select("id, title, price")
    .eq("instructor_id", userId);

  const courses = (courseRows ?? []) as unknown as {
    id: string; title: string; price: number | string | null;
  }[];

  const perCourse: CourseEarning[] = [];
  let totalEstimated = 0;
  let totalSales = 0;

  for (const c of courses) {
    const price = c.price === null ? 0 : Number(c.price);
    // count active, purchase-sourced enrollments
    const { count } = await supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("course_id", c.id)
      .eq("source", "purchase")
      .eq("status", "active");
    const sales = count ?? 0;
    const estimated = price * sales;
    totalEstimated += estimated;
    totalSales += sales;
    perCourse.push({ courseId: c.id, title: c.title, price, sales, estimated });
  }

  perCourse.sort((a, b) => b.estimated - a.estimated);
  return { totalEstimated, totalSales, perCourse };
}

/* ----------------------- Instructor free subscription --------------------- */

/** The instructor's current free QCM subscription scope, if any. */
export async function getInstructorFreeSub(
  userId: string
): Promise<{ facultyId: string; yearId: string } | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_subscriptions")
    .select("faculty_id, year_id, status")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(1);
  const row = (data?.[0] ?? null) as unknown as
    | { faculty_id: string; year_id: string }
    | null;
  if (!row) return null;
  return { facultyId: row.faculty_id, yearId: row.year_id };
}

/* --------------------- All courses (super-admin mgmt) --------------------- */

export type AdminCourseRow = {
  id: string;
  title: string;
  status: string;
  price: number;
  instructorName: string;
  boostRank: number;
  discountPercent: number;
};

/** Every non-archived course, for super-admin management. */
export async function getAllCoursesForAdmin(): Promise<AdminCourseRow[]> {
  const admin = createAdminClient();
  const { data } = await (admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        neq: (k: string, v: string) => {
          order: (c: string, o: { ascending: boolean }) => Promise<{ data: unknown }>;
        };
      };
    };
  })
    .from("courses")
    .select("id, title, status, price, instructor_id, boost_rank, discount_percent")
    .neq("status", "archived")
    .order("created_at", { ascending: false });

  const rows = (data ?? []) as {
    id: string; title: string; status: string;
    price: number | string | null; instructor_id: string | null;
    boost_rank: number | null; discount_percent: number | null;
  }[];

  const ids = Array.from(new Set(rows.map((r) => r.instructor_id).filter((x): x is string => Boolean(x))));
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: us } = await (admin as unknown as {
      from: (t: string) => { select: (c: string) => { in: (k: string, v: string[]) => Promise<{ data: unknown }> } };
    })
      .from("users").select("id, full_name, email").in("id", ids);
    for (const u of (us ?? []) as { id: string; full_name: string | null; email: string | null }[]) {
      names.set(u.id, u.full_name || u.email || "—");
    }
  }

  return rows.map((r) => ({
    id: r.id, title: r.title, status: r.status,
    price: r.price === null ? 0 : Number(r.price),
    instructorName: r.instructor_id ? names.get(r.instructor_id) ?? "—" : "—",
    boostRank: r.boost_rank ?? 0,
    discountPercent: r.discount_percent ?? 0,
  }));
}
