"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { PAYMENT_WAYS, UUID_RE, adminDb, notify, resolveCoursePayee } from "@/lib/manual-payments";
import { BOOK_KINDS, MAX_CHAPTERS, MAX_CHAPTER_MB, bookById, canEditBook, slugify, type BookKind, type BookRow } from "@/lib/books";
import { COURSE_YEARS } from "@/lib/course-years";
import { removeChapterCopies } from "@/lib/pdf-stamp";

export type BookResult = { ok: true; id?: string } | { ok: false; error: string };

const autoPublisher = (role: string) => role === "super_admin" || role === "admin";

async function requireAuthor() {
  const me = await getAppUser();
  if (!me) return { ok: false as const, error: "You must be signed in." };
  if (!["instructor", "admin", "super_admin"].includes(me.role)) return { ok: false as const, error: "Only instructors can add books." };
  return { ok: true as const, me };
}

async function editable(bookId: string) {
  const a = await requireAuthor();
  if (!a.ok) return a;
  if (!UUID_RE.test(String(bookId))) return { ok: false as const, error: "Book not found." };
  const book = await bookById(bookId);
  if (!book || !canEditBook(a.me, book)) return { ok: false as const, error: "Book not found." };
  return { ok: true as const, me: a.me, book };
}

function refresh(book: Pick<BookRow, "id" | "slug">) {
  revalidatePath("/dashboard/instructor/books");
  revalidatePath(`/dashboard/instructor/books/${book.id}`);
  revalidatePath(`/dashboard/books/${book.slug}`);
  revalidatePath("/dashboard/explore");
}

const money = (v: FormDataEntryValue | null): number | null => {
  const s = String(v ?? "").trim();
  if (s === "") return null;
  const n = Math.round(Number(s));
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? n : NaN;
};

/** Read and check the book form (create + edit). */
async function readForm(fd: FormData, authorId: string) {
  const title = String(fd.get("title") ?? "").replace(/\s+/g, " ").trim();
  const author = String(fd.get("author_name") ?? "").replace(/\s+/g, " ").trim();
  const description = String(fd.get("description") ?? "").trim().slice(0, 5000);
  const year = String(fd.get("study_year") ?? "").trim();
  const kind = String(fd.get("kind") ?? "") as BookKind;
  const language = ["fr", "en", "ar"].includes(String(fd.get("language"))) ? String(fd.get("language")) : "fr";
  const prices = { price_exam: money(fd.get("price_exam")), price_yearly: money(fd.get("price_yearly")), price_lifetime: money(fd.get("price_lifetime")) };
  const days = Math.round(Number(fd.get("exam_duration_days") ?? 30));
  if (title.length < 2) return { ok: false as const, error: "Give the book a title." };
  if (title.length > 160) return { ok: false as const, error: "The title is too long." };
  if (author.length < 2) return { ok: false as const, error: "Write the author's name." };
  if (year && !(COURSE_YEARS as readonly string[]).includes(year)) return { ok: false as const, error: "Choose a year from the list." };
  if (!BOOK_KINDS.includes(kind)) return { ok: false as const, error: "Choose the type of book." };
  if (Object.values(prices).some((p) => Number.isNaN(p))) return { ok: false as const, error: "Prices must be whole numbers in DZD." };
  if (!(days >= 1 && days <= 365)) return { ok: false as const, error: "Exam access lasts 1 to 365 days." };
  const picked = fd.getAll("ways").map(String).filter((w) => (PAYMENT_WAYS as readonly string[]).includes(w));
  const ways = fd.get("ways_sent") ? picked : [...PAYMENT_WAYS];
  if (ways.length === 0) return { ok: false as const, error: "Keep at least one way for students to pay." };
  if (ways.includes("manual") && !(await resolveCoursePayee(authorId))) {
    return { ok: false as const, error: "Add your BaridiMob / CCP account first (Payment account page), or untick BaridiMob / CCP." };
  }
  return {
    ok: true as const,
    value: {
      title,
      author_name: author,
      description: description || null,
      study_year: year || null,
      kind,
      language,
      ...prices,
      exam_duration_days: days,
      payment_methods: ways,
    },
  };
}

async function uniqueSlug(title: string): Promise<string> {
  const base = slugify(title) || "book";
  for (let i = 0; i < 20; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const { data } = await adminDb().from("books").select("id").eq("slug", slug).maybeSingle();
    if (!data) return slug;
  }
  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
}

export async function createBook(fd: FormData): Promise<BookResult> {
  const a = await requireAuthor();
  if (!a.ok) return a;
  const f = await readForm(fd, a.me.id);
  if (!f.ok) return f;
  const { data, error } = await adminDb()
    .from("books")
    .insert({ ...f.value, instructor_id: a.me.id, slug: await uniqueSlug(f.value.title), status: "draft" })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Could not create the book. Try again." };
  revalidatePath("/dashboard/instructor/books");
  return { ok: true, id: (data as { id: string }).id };
}

export async function updateBook(bookId: string, fd: FormData): Promise<BookResult> {
  const r = await editable(bookId);
  if (!r.ok) return r;
  const f = await readForm(fd, r.book.instructor_id ?? r.me.id);
  if (!f.ok) return f;
  const { error } = await adminDb().from("books").update({ ...f.value, updated_at: new Date().toISOString() }).eq("id", bookId);
  if (error) return { ok: false, error: "Could not save. Try again." };
  refresh(r.book);
  return { ok: true };
}

/* ---------------------------------- cover ---------------------------------- */

export async function uploadCover(bookId: string, fd: FormData): Promise<BookResult> {
  const r = await editable(bookId);
  if (!r.ok) return r;
  const file = fd.get("cover");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a picture first." };
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/jpeg" ? "jpg" : null;
  if (!ext) return { ok: false, error: "The cover must be a JPG, PNG or WebP picture." };
  if (file.size > 5 * 1024 * 1024) return { ok: false, error: "The cover must be smaller than 5 MB." };
  const path = `${bookId}/${crypto.randomUUID()}.${ext}`;
  const storage = createAdminClient().storage.from("book-covers");
  const { error } = await storage.upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (error) return { ok: false, error: "Could not upload the cover. Try again." };
  if (r.book.cover_path) await storage.remove([r.book.cover_path]).catch(() => null);
  await adminDb().from("books").update({ cover_path: path, updated_at: new Date().toISOString() }).eq("id", bookId);
  refresh(r.book);
  return { ok: true };
}

/* --------------------------------- chapters --------------------------------- */

/** Step 1 of a chapter upload: a one-time link the browser uses to send the PDF straight to storage. */
export async function startChapterUpload(bookId: string, fileName: string, size: number): Promise<{ ok: true; path: string; token: string } | { ok: false; error: string }> {
  const r = await editable(bookId);
  if (!r.ok) return r;
  if (!/\.pdf$/i.test(String(fileName ?? ""))) return { ok: false, error: "Only PDF files can be added." };
  if (!(Number(size) > 0)) return { ok: false, error: "This file is empty." };
  if (Number(size) > MAX_CHAPTER_MB * 1024 * 1024) return { ok: false, error: `This PDF is bigger than ${MAX_CHAPTER_MB} MB. Compress it first.` };
  const { data: count } = await adminDb().from("book_chapters").select("id").eq("book_id", bookId);
  if (((count ?? []) as unknown[]).length >= MAX_CHAPTERS) return { ok: false, error: `A book can hold ${MAX_CHAPTERS} chapters at most.` };
  const path = `${bookId}/${crypto.randomUUID()}.pdf`;
  const { data, error } = await createAdminClient().storage.from("book-files").createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "Could not start the upload. Try again." };
  return { ok: true, path, token: data.token };
}

const chapterTitle = (fileName: string) =>
  String(fileName ?? "")
    .replace(/\.pdf$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200) || "Chapter";

/** Step 2: the PDF is in storage; add it as the next chapter. */
export async function finishChapterUpload(bookId: string, path: string, fileName: string, size: number): Promise<BookResult> {
  const r = await editable(bookId);
  if (!r.ok) return r;
  if (typeof path !== "string" || !new RegExp(`^${bookId}/[0-9a-f-]{36}\\.pdf$`, "i").test(path)) return { ok: false, error: "Upload not recognised. Try again." };
  const db = adminDb();
  const { data: last } = await db.from("book_chapters").select("sort_order").eq("book_id", bookId).order("sort_order", { ascending: false }).limit(1);
  const next = (((last ?? []) as { sort_order: number }[])[0]?.sort_order ?? 0) + 1;
  const { data, error } = await db
    .from("book_chapters")
    .insert({ book_id: bookId, title: chapterTitle(fileName), storage_path: path, size_bytes: Math.max(0, Math.round(Number(size) || 0)) || null, sort_order: next })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Could not add the chapter. Try again." };
  refresh(r.book);
  return { ok: true, id: (data as { id: string }).id };
}

async function chapterOf(chapterId: string) {
  if (!UUID_RE.test(String(chapterId))) return { ok: false as const, error: "Chapter not found." };
  const { data } = await adminDb().from("book_chapters").select("id, book_id, sort_order, storage_path").eq("id", chapterId).maybeSingle();
  const c = data as { id: string; book_id: string; sort_order: number; storage_path: string | null } | null;
  if (!c) return { ok: false as const, error: "Chapter not found." };
  const r = await editable(c.book_id);
  if (!r.ok) return r;
  return { ok: true as const, c, book: r.book };
}

export async function renameChapter(chapterId: string, title: string): Promise<BookResult> {
  const r = await chapterOf(chapterId);
  if (!r.ok) return r;
  const t = String(title ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!t) return { ok: false, error: "Write a title." };
  await adminDb().from("book_chapters").update({ title: t }).eq("id", chapterId);
  refresh(r.book);
  return { ok: true };
}

export async function setChapterPreview(chapterId: string, free: boolean): Promise<BookResult> {
  const r = await chapterOf(chapterId);
  if (!r.ok) return r;
  await adminDb().from("book_chapters").update({ is_free_preview: !!free }).eq("id", chapterId);
  refresh(r.book);
  return { ok: true };
}

export async function moveChapter(chapterId: string, dir: -1 | 1): Promise<BookResult> {
  const r = await chapterOf(chapterId);
  if (!r.ok) return r;
  const db = adminDb();
  const { data } = await db.from("book_chapters").select("id, sort_order").eq("book_id", r.c.book_id).order("sort_order", { ascending: true });
  const list = (data ?? []) as { id: string; sort_order: number }[];
  const i = list.findIndex((x) => x.id === chapterId);
  const j = i + (dir < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= list.length) return { ok: true };
  [list[i], list[j]] = [list[j], list[i]];
  for (let k = 0; k < list.length; k++) if (list[k].sort_order !== k + 1) await db.from("book_chapters").update({ sort_order: k + 1 }).eq("id", list[k].id);
  refresh(r.book);
  return { ok: true };
}

export async function deleteChapter(chapterId: string): Promise<BookResult> {
  const r = await chapterOf(chapterId);
  if (!r.ok) return r;
  await removeChapterCopies(chapterId);
  if (r.c.storage_path) await createAdminClient().storage.from("book-files").remove([r.c.storage_path]).catch(() => null);
  await adminDb().from("book_chapters").delete().eq("id", chapterId);
  refresh(r.book);
  return { ok: true };
}

/* --------------------------------- publishing -------------------------------- */

/** Instructor: send for review. Admins publish their own books directly. */
export async function submitBook(bookId: string): Promise<BookResult> {
  const r = await editable(bookId);
  if (!r.ok) return r;
  const { data: ch } = await adminDb().from("book_chapters").select("id").eq("book_id", bookId).limit(1);
  if (((ch ?? []) as unknown[]).length === 0) return { ok: false, error: "Add at least one chapter (PDF) first." };
  if (!r.book.cover_path) return { ok: false, error: "Add a cover picture first." };
  const now = new Date().toISOString();
  if (autoPublisher(r.me.role)) {
    await adminDb().from("books").update({ status: "published", published_at: r.book.published_at ?? now, reject_reason: null, updated_at: now }).eq("id", bookId);
  } else {
    await adminDb().from("books").update({ status: "pending_review", reject_reason: null, updated_at: now }).eq("id", bookId);
    const { data: admins } = await adminDb().from("users").select("id").eq("role", "super_admin");
    await notify(((admins ?? []) as { id: string }[]).map((u) => u.id), {
      kind: "book_review",
      title: "A new ebook is waiting for review",
      body: `${r.book.title} · by ${r.book.author_name}`,
      href: "/dashboard/admin/books",
      key: `book-review:${bookId}:${now}`,
    });
  }
  refresh(r.book);
  return { ok: true };
}

/** Take the book off the store (students who bought it keep reading it). */
export async function unpublishBook(bookId: string): Promise<BookResult> {
  const r = await editable(bookId);
  if (!r.ok) return r;
  await adminDb().from("books").update({ status: "draft", updated_at: new Date().toISOString() }).eq("id", bookId);
  refresh(r.book);
  return { ok: true };
}

/* ------------------------------- admin review -------------------------------- */

async function requireReviewer() {
  const me = await getAppUser();
  if (!me || !["admin", "super_admin"].includes(me.role)) return { ok: false as const, error: "Only admins can review books." };
  return { ok: true as const, me };
}

export async function publishBook(bookId: string): Promise<BookResult> {
  const a = await requireReviewer();
  if (!a.ok) return a;
  const book = UUID_RE.test(String(bookId)) ? await bookById(bookId) : null;
  if (!book) return { ok: false, error: "Book not found." };
  const now = new Date().toISOString();
  await adminDb().from("books").update({ status: "published", published_at: book.published_at ?? now, reject_reason: null, updated_at: now }).eq("id", bookId);
  if (book.instructor_id) {
    await notify([book.instructor_id], { kind: "book_published", title: "Your ebook is published", body: `${book.title} is now on Explore.`, href: `/dashboard/books/${book.slug}`, key: `book-pub:${bookId}:${now}` });
  }
  refresh(book);
  revalidatePath("/dashboard/admin/books");
  return { ok: true };
}

export async function rejectBook(bookId: string, reason: string): Promise<BookResult> {
  const a = await requireReviewer();
  if (!a.ok) return a;
  const why = String(reason ?? "").trim().slice(0, 500);
  if (why.length < 3) return { ok: false, error: "Write a short reason so the author knows what to fix." };
  const book = UUID_RE.test(String(bookId)) ? await bookById(bookId) : null;
  if (!book) return { ok: false, error: "Book not found." };
  const now = new Date().toISOString();
  await adminDb().from("books").update({ status: "draft", reject_reason: why, updated_at: now }).eq("id", bookId);
  if (book.instructor_id) {
    await notify([book.instructor_id], { kind: "book_rejected", title: "Your ebook needs changes", body: `${book.title}: ${why}`, href: `/dashboard/instructor/books/${bookId}`, key: `book-rej:${bookId}:${now}` });
  }
  refresh(book);
  revalidatePath("/dashboard/admin/books");
  return { ok: true };
}
