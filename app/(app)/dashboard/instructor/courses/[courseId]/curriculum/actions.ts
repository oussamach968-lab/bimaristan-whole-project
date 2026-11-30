"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient, createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { canEditLesson, lessonRef } from "@/lib/lesson-materials";

export type CurriculumResult = { ok: true; id?: string } | { ok: false; error: string };

async function requireOwnerOrAdmin() {
  const me = await getAppUser();
  if (!me) return { ok: false as const, error: "Not signed in." };
  if (me.role === "instructor" || me.role === "super_admin" || me.role === "admin") {
    return { ok: true as const, userId: me.id };
  }
  return { ok: false as const, error: "Not authorized." };
}

// RLS (owns_course / is_super_admin) enforces that only the course owner or an
// admin can write these rows, so we rely on it rather than re-checking here.

export async function addSection(
  courseId: string,
  formData: FormData
): Promise<CurriculumResult> {
  const auth = await requireOwnerOrAdmin();
  if (!auth.ok) return auth;
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return { ok: false, error: "Section title is required." };

  const supabase = await createClient();
  const db = supabase as unknown as {
    from: (t: string) => {
      select: (c: string) => { eq: (k: string, v: string) => { order: (c: string, o: { ascending: boolean }) => { limit: (n: number) => Promise<{ data: { sort_order: number }[] | null }> } } };
      insert: (v: Record<string, unknown>) => { select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> } };
    };
  };

  // next sort_order
  const { data: last } = await db
    .from("course_sections")
    .select("sort_order")
    .eq("course_id", courseId)
    .order("sort_order", { ascending: false })
    .limit(1);
  const nextOrder = (last?.[0]?.sort_order ?? 0) + 1;

  const { data, error } = await db
    .from("course_sections")
    .insert({ course_id: courseId, title, sort_order: nextOrder })
    .select("id")
    .single<{ id: string }>();

  if (error) return { ok: false, error: error.message };
  revalidatePath(`/dashboard/instructor/courses/${courseId}/curriculum`);
  return { ok: true, id: data?.id };
}

export async function deleteSection(
  courseId: string,
  sectionId: string
): Promise<CurriculumResult> {
  const auth = await requireOwnerOrAdmin();
  if (!auth.ok) return auth;

  const supabase = await createClient();
  const { error } = await (supabase as unknown as {
    from: (t: string) => { delete: () => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
  })
    .from("course_sections")
    .delete()
    .eq("id", sectionId);

  if (error) return { ok: false, error: error.message };
  revalidatePath(`/dashboard/instructor/courses/${courseId}/curriculum`);
  return { ok: true };
}

export async function addLesson(
  courseId: string,
  sectionId: string,
  payload: { title: string; isFreePreview: boolean; videoUrl?: string }
): Promise<CurriculumResult> {
  const auth = await requireOwnerOrAdmin();
  if (!auth.ok) return auth;
  const title = String(payload?.title ?? "").replace(/\s+/g, " ").trim();
  if (!title) return { ok: false, error: "Lesson title is required." };
  if (title.length > 200) return { ok: false, error: "The title is too long (200 letters at most)." };
  const videoUrl = String(payload?.videoUrl ?? "").trim();
  if (videoUrl && !/^https:\/\/\S+$/i.test(videoUrl))
    return { ok: false, error: "The video link must start with https:// (Bunny Stream, YouTube or Vimeo)." };

  const supabase = await createClient();
  const db = supabase as unknown as {
    from: (t: string) => {
      select: (c: string) => { eq: (k: string, v: string) => { order: (c: string, o: { ascending: boolean }) => { limit: (n: number) => Promise<{ data: { sort_order: number }[] | null }> } } };
      insert: (v: Record<string, unknown>) => { select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> } };
    };
  };

  const { data: last } = await db
    .from("course_lessons")
    .select("sort_order")
    .eq("section_id", sectionId)
    .order("sort_order", { ascending: false })
    .limit(1);
  const nextOrder = (last?.[0]?.sort_order ?? 0) + 1;

  const { data, error } = await db
    .from("course_lessons")
    .insert({
      section_id: sectionId,
      title,
      content_type: videoUrl ? "video" : "text",
      content_url: videoUrl || null,
      video_url: videoUrl || null,
      is_free_preview: !!payload?.isFreePreview,
      sort_order: nextOrder,
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) return { ok: false, error: error?.message ?? "Could not add the lesson." };
  revalidatePath(`/dashboard/instructor/courses/${courseId}/curriculum`);
  return { ok: true, id: data.id };
}

export async function deleteLesson(
  courseId: string,
  lessonId: string
): Promise<CurriculumResult> {
  const auth = await requireOwnerOrAdmin();
  if (!auth.ok) return auth;

  // The lesson's uploaded PDFs are removed from storage too, once the lesson is gone
  // (only when this person may edit it).
  const me = await getAppUser();
  const ref = await lessonRef(lessonId);
  let paths: string[] = [];
  if (me && ref && canEditLesson(me, ref)) {
    const { data: files } = await adminDb().from("lesson_files").select("storage_path").eq("lesson_id", lessonId);
    paths = ((files ?? []) as { storage_path: string | null }[]).map((f) => f.storage_path).filter(Boolean) as string[];
  }

  const supabase = await createClient();
  const { error } = await (supabase as unknown as {
    from: (t: string) => { delete: () => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
  })
    .from("course_lessons")
    .delete()
    .eq("id", lessonId);

  if (error) return { ok: false, error: error.message };
  if (paths.length && !(await lessonRef(lessonId))) {
    await createAdminClient().storage.from("lesson-files").remove(paths).catch(() => null);
  }
  revalidatePath(`/dashboard/instructor/courses/${courseId}/curriculum`);
  return { ok: true };
}
