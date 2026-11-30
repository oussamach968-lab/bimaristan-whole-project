import "server-only";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

import { createAdminClient } from "@/lib/supabase/server";
import { adminDb } from "@/lib/manual-payments";

/**
 * Every student reads his own copy of a lesson / ebook PDF, with his email printed on
 * every page (big and light across the page, and a line at the bottom). If the file is
 * shared, the copy tells who shared it.
 *
 * The copy is made when the student opens the file and sent straight to him; it is NOT
 * saved in storage any more (saved copies, one per student per file, filled the
 * Supabase storage). Old saved copies can be deleted from Admin → Storage.
 */

function safeText(s: string): string {
  // the built-in PDF font only knows basic Latin letters
  return s.replace(/[^\x20-\x7E]/g, "?").slice(0, 80);
}

export async function stampPdf(original: Uint8Array, who: string, when: Date): Promise<Uint8Array> {
  const doc = await PDFDocument.load(original, { ignoreEncryption: true, updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const small = await doc.embedFont(StandardFonts.Helvetica);
  const label = safeText(who);
  const day = `${when.getUTCDate()}/${when.getUTCMonth() + 1}/${when.getUTCFullYear()}`;
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const size = Math.max(14, Math.min(width, height) / 22);
    const textW = font.widthOfTextAtSize(label, size);
    // three diagonal copies across the page
    for (const f of [0.22, 0.5, 0.78]) {
      page.drawText(label, {
        x: width / 2 - (textW / 2) * Math.cos(Math.PI / 6),
        y: height * f - (textW / 2) * Math.sin(Math.PI / 6),
        size,
        font,
        color: rgb(0.55, 0.55, 0.6),
        opacity: 0.16,
        rotate: degrees(30),
      });
    }
    const foot = safeText(`Licensed to ${who} - Bimaristan - ${day} - do not share`);
    page.drawText(foot, { x: 18, y: 10, size: 7, font: small, color: rgb(0.4, 0.4, 0.45), opacity: 0.7 });
  }
  doc.setProducer("Bimaristan");
  doc.setSubject(`Licensed to ${label}`);
  return doc.save({ useObjectStreams: true });
}

/**
 * Stamp `storagePath` (in `bucket`) for this student and send it as a stream
 * (a stream, so big files are not cut by the hosting response limit).
 * Nothing is written to storage.
 */
export async function stampedPdfResponse(bucket: string, storagePath: string, user: { id: string; email: string | null }, fileName = "document.pdf"): Promise<Response> {
  const { data: blob, error } = await createAdminClient().storage.from(bucket).download(storagePath);
  if (error || !blob) return new Response("This file can't be opened right now. Please try again.", { status: 502 });
  let stamped: Uint8Array;
  try {
    stamped = await stampPdf(new Uint8Array(await blob.arrayBuffer()), user.email ?? user.id, new Date());
  } catch (e) {
    console.error("[pdf-stamp] could not stamp", storagePath, String(e).slice(0, 200));
    return new Response("This file can't be opened right now. Please tell your instructor.", { status: 502 });
  }
  const CHUNK = 256 * 1024;
  let at = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= stamped.length) return controller.close();
      controller.enqueue(stamped.subarray(at, at + CHUNK));
      at += CHUNK;
    },
  });
  const safeName = fileName.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "document.pdf";
  return new Response(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeName}"`,
      // personal file: only this browser may keep it, for a while (opening it again is instant)
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/* ---- old saved copies (kept so they can be cleaned up) ---- */

type CopyPlace = { bucket: string; table: string; fk: string; prefix: string };
const LESSON: CopyPlace = { bucket: "lesson-files", table: "lesson_file_copies", fk: "file_id", prefix: "wm" };
export const BOOK_COPIES: CopyPlace = { bucket: "book-files", table: "book_chapter_copies", fk: "chapter_id", prefix: "wm" };

/** The storage path of this student's stamped copy (made now if needed). */
export async function stampedCopyIn(place: CopyPlace, file: { id: string; storage_path: string }, user: { id: string; email: string | null }): Promise<string | null> {
  const db = adminDb();
  const { data } = await db.from(place.table).select("path").eq(place.fk, file.id).eq("user_id", user.id).maybeSingle();
  const existing = (data as { path: string } | null)?.path;
  if (existing) return existing;

  const storage = createAdminClient().storage.from(place.bucket);
  const { data: blob, error } = await storage.download(file.storage_path);
  if (error || !blob) return null;
  const original = new Uint8Array(await blob.arrayBuffer());
  let stamped: Uint8Array;
  try {
    stamped = await stampPdf(original, user.email ?? user.id, new Date());
  } catch (e) {
    console.error("[pdf-stamp] could not stamp", file.id, String(e).slice(0, 200));
    return null;
  }
  const path = `${place.prefix}/${file.id}/${user.id}.pdf`;
  const { error: upErr } = await storage.upload(path, stamped, { contentType: "application/pdf", upsert: true });
  if (upErr) return null;
  await db.from(place.table).upsert({ [place.fk]: file.id, user_id: user.id, path }, { onConflict: `${place.fk},user_id` });
  return path;
}

export async function stampedCopyPath(file: { id: string; storage_path: string }, user: { id: string; email: string | null }): Promise<string | null> {
  return stampedCopyIn(LESSON, file, user);
}

/** Remove the stamped copies of a book chapter (when it is deleted or replaced). */
export async function removeChapterCopies(chapterId: string): Promise<void> {
  const { data } = await adminDb().from("book_chapter_copies").select("path").eq("chapter_id", chapterId);
  const paths = ((data ?? []) as { path: string }[]).map((r) => r.path);
  if (paths.length) await createAdminClient().storage.from("book-files").remove(paths).catch(() => null);
  await adminDb().from("book_chapter_copies").delete().eq("chapter_id", chapterId);
}

/** Remove the stamped copies of a file (when the file is deleted or replaced). */
export async function removeCopies(fileId: string): Promise<void> {
  const { data } = await adminDb().from("lesson_file_copies").select("path").eq("file_id", fileId);
  const paths = ((data ?? []) as { path: string }[]).map((r) => r.path);
  if (paths.length) await createAdminClient().storage.from("lesson-files").remove(paths).catch(() => null);
}
