import { adminDb } from "@/lib/manual-payments";
import { canViewLesson, lessonRef } from "@/lib/lesson-materials";
import { annotationHandlers } from "@/lib/reader-annotations";

export const dynamic = "force-dynamic";

/** My highlights / notes / underlines / drawings on a lesson PDF. */
export const { GET, POST, PATCH, DELETE } = annotationHandlers({
  table: "lesson_file_annotations",
  fk: "file_id",
  canRead: async (me, fileId) => {
    const { data } = await adminDb().from("lesson_files").select("lesson_id").eq("id", fileId).maybeSingle();
    const f = data as { lesson_id: string } | null;
    if (!f) return false;
    const ref = await lessonRef(f.lesson_id);
    return !!ref && (await canViewLesson(me, ref));
  },
});
