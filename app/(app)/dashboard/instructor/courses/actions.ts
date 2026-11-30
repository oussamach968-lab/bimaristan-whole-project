"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { PAYMENT_WAYS, resolveCoursePayee } from "@/lib/manual-payments";

export type CourseResult = { ok: true; id?: string; slug?: string } | { ok: false; error: string };

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

async function requireInstructor() {
  const me = await getAppUser();
  if (!me) return { ok: false as const, error: "You must be signed in." };
  const role = me.role;
  if (role === "instructor" || role === "super_admin" || role === "admin") {
    return { ok: true as const, userId: me.id, role };
  }
  return { ok: false as const, error: "Only instructors can manage courses." };
}

/** Admins/super-admins are their own reviewers — their courses skip review. */
function isAutoPublisher(role: string): boolean {
  return role === "super_admin" || role === "admin";
}

export async function createCourse(formData: FormData): Promise<CourseResult> {
  const auth = await requireInstructor();
  if (!auth.ok) return auth;

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const language = String(formData.get("language") ?? "ar").trim() || "ar";
  const priceRaw = String(formData.get("price") ?? "").trim();
  const studyYear = String(formData.get("study_year") ?? "").trim();
  const thumbnailUrl = String(formData.get("thumbnail_url") ?? "").trim();
  const telegramUrl = String(formData.get("telegram_url") ?? "").trim();
  const examDurationDaysRaw = formData.get("exam_duration_days");
  const examDurationDays = examDurationDaysRaw ? Math.min(Math.max(parseInt(String(examDurationDaysRaw)), 1), 365) : 30;
  const priceExam = formData.get("price_exam") !== "" && formData.get("price_exam") !== null ? Number(formData.get("price_exam")) : null;
  const priceYearly = formData.get("price_yearly") !== "" && formData.get("price_yearly") !== null ? Number(formData.get("price_yearly")) : null;
  const priceLifetime = formData.get("price_lifetime") !== "" && formData.get("price_lifetime") !== null ? Number(formData.get("price_lifetime")) : null;
  // Use lowest set price as the main `price` field (for sorting/display).
  const mainPrice = [priceExam, priceYearly, priceLifetime].filter((p): p is number => p !== null)[0] ?? 0;
  if (!title) return { ok: false, error: "Course title is required." };

  // How students may pay (all three unless the instructor unticked some).
  const picked = formData.getAll("ways").map(String).filter((w) => (PAYMENT_WAYS as readonly string[]).includes(w));
  const ways = formData.get("ways_sent") ? picked : [...PAYMENT_WAYS];
  if (ways.length === 0) return { ok: false, error: "Keep at least one way for students to pay." };
  if (ways.includes("manual") && !(await resolveCoursePayee(auth.userId))) {
    return { ok: false, error: "To accept BaridiMob / CCP, first add your account on the Payment account page (or untick BaridiMob / CCP)." };
  }

  const slug = `${slugify(title)}-${Math.random().toString(36).slice(2, 7)}`;
  const supabase = await createClient();

  const { data, error } = await (supabase as unknown as {
    from: (t: string) => {
      insert: (v: Record<string, unknown>) => {
        select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> };
      };
    };
  })
    .from("courses")
    .insert({
      instructor_id: auth.userId,
      created_by: auth.userId,
      title,
      slug,
      description: description || null,
      language,
      study_year: studyYear || null,
      thumbnail_url: thumbnailUrl || null,
      telegram_url: telegramUrl || null,
      exam_duration_days: examDurationDays,
      price_exam: priceExam,
      price_yearly: priceYearly,
      price_lifetime: priceLifetime,
      price: mainPrice,
      payment_methods: ways,
      status: isAutoPublisher(auth.role) ? "published" : "draft",
      ...(isAutoPublisher(auth.role) ? { published_at: new Date().toISOString() } : {}),
    })
    .select("id, slug")
    .single<{ id: string; slug: string }>();

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/instructor");
  return { ok: true, id: data?.id, slug: data?.slug };
}

export async function updateCourse(
  courseId: string,
  formData: FormData
): Promise<CourseResult> {
  const auth = await requireInstructor();
  if (!auth.ok) return auth;

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const language = String(formData.get("language") ?? "ar").trim() || "ar";
  const priceRaw = String(formData.get("price") ?? "").trim();
  const studyYear = String(formData.get("study_year") ?? "").trim();
  const thumbnailUrl = String(formData.get("thumbnail_url") ?? "").trim();
  const telegramUrl = String(formData.get("telegram_url") ?? "").trim();
  const examDurRaw = formData.get("exam_duration_days");
  const examDurationDays = examDurRaw ? Math.min(Math.max(parseInt(String(examDurRaw)), 1), 365) : 30;
  const priceExam2 = formData.get("price_exam") !== "" && formData.get("price_exam") !== null ? Number(formData.get("price_exam")) : null;
  const priceYearly2 = formData.get("price_yearly") !== "" && formData.get("price_yearly") !== null ? Number(formData.get("price_yearly")) : null;
  const priceLifetime2 = formData.get("price_lifetime") !== "" && formData.get("price_lifetime") !== null ? Number(formData.get("price_lifetime")) : null;
  const mainPrice2 = [priceExam2, priceYearly2, priceLifetime2].filter((p): p is number => p !== null)[0] ?? 0;
  if (!title) return { ok: false, error: "Course title is required." };

  const supabase = await createClient();
  // RLS ensures only the owner (while unpublished) or admin can update.
  const { error } = await (supabase as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
    };
  })
    .from("courses")
    .update({
      title,
      description: description || null,
      language,
      study_year: studyYear || null,
      thumbnail_url: thumbnailUrl || null,
      telegram_url: telegramUrl || null,
      exam_duration_days: examDurationDays,
      price_exam: priceExam2,
      price_yearly: priceYearly2,
      price_lifetime: priceLifetime2,
      price: mainPrice2,
    })
    .eq("id", courseId);

  if (error) return { ok: false, error: error.message };
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  revalidatePath("/dashboard/instructor");
  return { ok: true, id: courseId };
}

/** Submit a draft for review (status → pending_review). */
export async function submitForReview(courseId: string): Promise<CourseResult> {
  const auth = await requireInstructor();
  if (!auth.ok) return auth;

  const supabase = await createClient();
  const { error } = await (supabase as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
    };
  })
    .from("courses")
    .update({ status: "pending_review" })
    .eq("id", courseId);

  if (error) return { ok: false, error: error.message };
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  revalidatePath("/dashboard/instructor");
  return { ok: true, id: courseId };
}
