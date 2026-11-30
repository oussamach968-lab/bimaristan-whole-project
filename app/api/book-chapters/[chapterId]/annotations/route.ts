import { chapterAccess } from "@/lib/books";
import { annotationHandlers } from "@/lib/reader-annotations";

export const dynamic = "force-dynamic";

/** My highlights / notes / underlines / drawings on an ebook chapter. */
export const { GET, POST, PATCH, DELETE } = annotationHandlers({
  table: "book_annotations",
  fk: "chapter_id",
  canRead: async (me, chapterId) => !!(await chapterAccess(me, chapterId))?.allowed,
});
