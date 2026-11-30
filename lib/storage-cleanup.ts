import "server-only";

import { createAdminClient } from "@/lib/supabase/server";
import { adminDb } from "@/lib/manual-payments";

/**
 * Saved watermark copies (one per student per PDF, in the "wm/" folder of the
 * book-files and lesson-files buckets). The site doesn't save them any more; these
 * helpers find and delete the old ones to free Supabase storage.
 */
export const COPY_BUCKETS = [
  { bucket: "book-files", table: "book_chapter_copies", label: "Ebook chapters" },
  { bucket: "lesson-files", table: "lesson_file_copies", label: "Course PDFs" },
] as const;

type Entry = { name: string; id: string | null; metadata: { size?: number } | null };

async function listAll(bucket: string, prefix: string): Promise<Entry[]> {
  const storage = createAdminClient().storage.from(bucket);
  const out: Entry[] = [];
  for (let offset = 0; offset < 200000; offset += 1000) {
    const { data, error } = await storage.list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error || !data) break;
    out.push(...(data as unknown as Entry[]));
    if (data.length < 1000) break;
  }
  return out;
}

/** Every saved copy in a bucket: path + size. */
export async function findCopies(bucket: string): Promise<{ path: string; size: number }[]> {
  const files: { path: string; size: number }[] = [];
  for (const folder of await listAll(bucket, "wm")) {
    if (folder.id) {
      files.push({ path: `wm/${folder.name}`, size: folder.metadata?.size ?? 0 });
      continue;
    }
    for (const f of await listAll(bucket, `wm/${folder.name}`)) {
      if (f.id) files.push({ path: `wm/${folder.name}/${f.name}`, size: f.metadata?.size ?? 0 });
    }
  }
  return files;
}

export type CopyStats = { bucket: string; label: string; files: number; bytes: number };

export async function copyStats(): Promise<CopyStats[]> {
  const out: CopyStats[] = [];
  for (const b of COPY_BUCKETS) {
    const files = await findCopies(b.bucket).catch(() => []);
    out.push({ bucket: b.bucket, label: b.label, files: files.length, bytes: files.reduce((s, f) => s + f.size, 0) });
  }
  return out;
}

/** Delete them all (100 at a time). Originals are never touched: only paths under "wm/". */
export async function deleteAllCopies(): Promise<{ files: number; bytes: number }> {
  let files = 0;
  let bytes = 0;
  for (const b of COPY_BUCKETS) {
    const list = (await findCopies(b.bucket)).filter((f) => f.path.startsWith("wm/"));
    const storage = createAdminClient().storage.from(b.bucket);
    for (let i = 0; i < list.length; i += 100) {
      const part = list.slice(i, i + 100);
      const { error } = await storage.remove(part.map((f) => f.path));
      if (!error) {
        files += part.length;
        bytes += part.reduce((s, f) => s + f.size, 0);
      }
    }
    // the list of saved copies is not needed any more
    await adminDb().from(b.table).delete().neq("path", "");
  }
  return { files, bytes };
}

export const mb = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2)} GB` : `${(n / 1024 ** 2).toFixed(1)} MB`);
