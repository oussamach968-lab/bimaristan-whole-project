import "server-only";

import { adminDb } from "@/lib/manual-payments";
import type { AppUser } from "@/lib/supabase/types";

/**
 * Ebooks (server side only). Pages and actions check who the person is first,
 * then read / write here with the service role.
 */

export type BookKind = "resume" | "reorganization" | "mcq" | "others";
export type BookPlan = "exam" | "yearly" | "lifetime";
export type BookStatus = "draft" | "pending_review" | "published" | "archived";

export const BOOK_KINDS: BookKind[] = ["resume", "reorganization", "mcq", "others"];
export const BOOK_KIND_LABEL: Record<BookKind, string> = {
  resume: "Summary",
  reorganization: "Reorganization",
  mcq: "MCQ book",
  others: "Others (doctors)",
};
export const BOOK_PLANS: BookPlan[] = ["exam", "yearly", "lifetime"];
export const BOOK_PLAN_LABEL: Record<BookPlan, string> = { exam: "Exam Access", yearly: "Yearly", lifetime: "Lifetime" };
export const MAX_CHAPTER_MB = 80;
export const MAX_CHAPTERS = 60;
/** A book saved on the phone must be checked online at least this often. */
export const OFFLINE_DAYS = 3;

export type BookRow = {
  id: string;
  instructor_id: string | null;
  title: string;
  slug: string;
  author_name: string;
  description: string | null;
  cover_path: string | null;
  study_year: string | null;
  kind: BookKind;
  language: string;
  price_exam: number | string | null;
  price_yearly: number | string | null;
  price_lifetime: number | string | null;
  exam_duration_days: number;
  payment_methods: string[] | null;
  status: BookStatus;
  reject_reason: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};
export const BOOK_COLS =
  "id, instructor_id, title, slug, author_name, description, cover_path, study_year, kind, language, price_exam, price_yearly, price_lifetime, exam_duration_days, payment_methods, status, reject_reason, published_at, created_at, updated_at";

export type Chapter = { id: string; title: string; sortOrder: number; sizeBytes: number | null; isFreePreview: boolean; hasFile: boolean };

export type PlanPrice = { plan: BookPlan; price: number };

/** The plans this book is sold with (a plan without a price is not offered). */
export function bookPlans(b: Pick<BookRow, "price_exam" | "price_yearly" | "price_lifetime">): PlanPrice[] {
  const out: PlanPrice[] = [];
  const map: Record<BookPlan, number | string | null> = { exam: b.price_exam, yearly: b.price_yearly, lifetime: b.price_lifetime };
  for (const p of BOOK_PLANS) {
    const v = map[p];
    if (v !== null && v !== undefined && v !== "") out.push({ plan: p, price: Math.max(0, Math.round(Number(v))) });
  }
  return out;
}

/** A book with no paid plan at all is free. */
export function isFreeBook(b: Pick<BookRow, "price_exam" | "price_yearly" | "price_lifetime">): boolean {
  const plans = bookPlans(b);
  return plans.length === 0 || plans.every((p) => p.price === 0);
}

export function planExpiry(plan: BookPlan | "free", examDays: number, from = new Date()): string | null {
  if (plan === "lifetime" || plan === "free") return null;
  const days = plan === "yearly" ? 365 : examDays;
  return new Date(from.getTime() + days * 86_400_000).toISOString();
}

export const coverUrl = (b: Pick<BookRow, "id" | "cover_path" | "updated_at">) =>
  b.cover_path ? `/api/book-cover/${b.id}?v=${encodeURIComponent(b.updated_at)}` : null;

export async function bookById(id: string): Promise<BookRow | null> {
  const { data } = await adminDb().from("books").select(BOOK_COLS).eq("id", id).maybeSingle();
  return (data as BookRow | null) ?? null;
}

export async function bookBySlug(slug: string): Promise<BookRow | null> {
  const { data } = await adminDb().from("books").select(BOOK_COLS).eq("slug", slug).maybeSingle();
  return (data as BookRow | null) ?? null;
}

export async function chaptersOf(bookId: string): Promise<Chapter[]> {
  const { data } = await adminDb()
    .from("book_chapters")
    .select("id, title, sort_order, size_bytes, is_free_preview, storage_path")
    .eq("book_id", bookId)
    .order("sort_order", { ascending: true });
  return ((data ?? []) as { id: string; title: string; sort_order: number; size_bytes: number | null; is_free_preview: boolean; storage_path: string | null }[]).map((c) => ({
    id: c.id,
    title: c.title,
    sortOrder: c.sort_order,
    sizeBytes: c.size_bytes === null ? null : Number(c.size_bytes),
    isFreePreview: c.is_free_preview,
    hasFile: !!c.storage_path,
  }));
}

type Me = Pick<AppUser, "id" | "role">;

/** The author of this book, or any admin, may edit it. */
export function canEditBook(me: Me, b: Pick<BookRow, "instructor_id">): boolean {
  return me.role === "super_admin" || me.role === "admin" || (me.role === "instructor" && b.instructor_id === me.id);
}

export type Access = { full: boolean; editor: boolean; plan: string | null; expiresAt: string | null; expired: boolean };

/** What this person may read in this book. */
export async function bookAccess(me: Me | null, b: BookRow): Promise<Access> {
  if (!me) return { full: false, editor: false, plan: null, expiresAt: null, expired: false };
  if (canEditBook(me, b)) return { full: true, editor: true, plan: null, expiresAt: null, expired: false };
  const { data } = await adminDb()
    .from("book_purchases")
    .select("plan, status, expires_at")
    .eq("book_id", b.id)
    .eq("student_id", me.id)
    .maybeSingle();
  const p = data as { plan: string; status: string; expires_at: string | null } | null;
  if (!p || p.status !== "active") return { full: false, editor: false, plan: null, expiresAt: null, expired: false };
  const expired = !!p.expires_at && new Date(p.expires_at).getTime() <= Date.now();
  return { full: !expired, editor: false, plan: p.plan, expiresAt: p.expires_at, expired };
}

/** Chapter + its book, and whether this person may open it. */
export async function chapterAccess(me: Me | null, chapterId: string) {
  const { data } = await adminDb().from("book_chapters").select("id, book_id, title, storage_path, is_free_preview").eq("id", chapterId).maybeSingle();
  const c = data as { id: string; book_id: string; title: string; storage_path: string | null; is_free_preview: boolean } | null;
  if (!c) return null;
  const book = await bookById(c.book_id);
  if (!book) return null;
  const access = await bookAccess(me, book);
  const published = book.status === "published";
  const allowed = access.editor || (published && (access.full || (c.is_free_preview && !!me)));
  return { chapter: c, book, access, allowed, fullAccess: access.full };
}

/* --------------------------------- listings --------------------------------- */

export type BookCard = {
  id: string;
  slug: string;
  title: string;
  author: string;
  cover: string | null;
  year: string | null;
  kind: BookKind;
  plans: PlanPrice[];
  fromPrice: number;
  free: boolean;
  chapters: number;
};

export async function publishedBooks(): Promise<BookCard[]> {
  const db = adminDb();
  const { data } = await db.from("books").select(BOOK_COLS).eq("status", "published").order("published_at", { ascending: false });
  const rows = (data ?? []) as BookRow[];
  const ids = rows.map((r) => r.id);
  const counts = new Map<string, number>();
  if (ids.length) {
    const { data: ch } = await db.from("book_chapters").select("book_id").in("book_id", ids);
    for (const c of (ch ?? []) as { book_id: string }[]) counts.set(c.book_id, (counts.get(c.book_id) ?? 0) + 1);
  }
  return rows.map((b) => toCard(b, counts.get(b.id) ?? 0));
}

export function toCard(b: BookRow, chapters: number): BookCard {
  const plans = bookPlans(b);
  const paid = plans.filter((p) => p.price > 0).map((p) => p.price);
  return {
    id: b.id,
    slug: b.slug,
    title: b.title,
    author: b.author_name,
    cover: coverUrl(b),
    year: b.study_year,
    kind: b.kind,
    plans,
    fromPrice: paid.length ? Math.min(...paid) : 0,
    free: isFreeBook(b),
    chapters,
  };
}

export type MyBook = BookCard & { plan: string; expiresAt: string | null; expired: boolean };

export async function myBooks(userId: string): Promise<MyBook[]> {
  const db = adminDb();
  const { data: ps } = await db
    .from("book_purchases")
    .select("book_id, plan, expires_at, activated_at")
    .eq("student_id", userId)
    .eq("status", "active")
    .order("activated_at", { ascending: false });
  const purchases = (ps ?? []) as { book_id: string; plan: string; expires_at: string | null }[];
  if (!purchases.length) return [];
  const { data: bs } = await db.from("books").select(BOOK_COLS).in("id", purchases.map((p) => p.book_id));
  const books = new Map(((bs ?? []) as BookRow[]).map((b) => [b.id, b]));
  const { data: ch } = await db.from("book_chapters").select("book_id").in("book_id", purchases.map((p) => p.book_id));
  const counts = new Map<string, number>();
  for (const c of (ch ?? []) as { book_id: string }[]) counts.set(c.book_id, (counts.get(c.book_id) ?? 0) + 1);
  const out: MyBook[] = [];
  for (const p of purchases) {
    const b = books.get(p.book_id);
    if (!b) continue;
    out.push({ ...toCard(b, counts.get(b.id) ?? 0), plan: p.plan, expiresAt: p.expires_at, expired: !!p.expires_at && new Date(p.expires_at).getTime() <= Date.now() });
  }
  return out;
}

/* ------------------------------ granting access ------------------------------ */

/**
 * Give the student the book with this plan (after payment, free or 100% code).
 * Reuses the student's row for this book (a renewal moves the end date).
 */
export async function activateBook(input: {
  bookId: string;
  studentId: string;
  plan: BookPlan | "free";
  source: "purchase" | "free" | "promo" | "admin_grant";
  paidAmount?: number | null;
  purchaseId?: string | null;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const db = adminDb();
  const book = await bookById(input.bookId);
  if (!book) return { ok: false, error: "This book isn't available." };
  const now = new Date();
  const values = {
    plan: input.plan,
    status: "active",
    source: input.source,
    expires_at: planExpiry(input.plan, book.exam_duration_days, now),
    activated_at: now.toISOString(),
    ...(input.paidAmount !== undefined ? { paid_amount: input.paidAmount } : {}),
  };
  const { data: ex } = await db.from("book_purchases").select("id").eq("book_id", input.bookId).eq("student_id", input.studentId).maybeSingle();
  const existing = (ex as { id: string } | null)?.id ?? null;
  if (existing) {
    const { error } = await db.from("book_purchases").update(values).eq("id", existing);
    if (error) return { ok: false, error: "Could not give access to the book. Try again." };
    return { ok: true, id: existing };
  }
  const { data, error } = await db
    .from("book_purchases")
    .insert({ book_id: input.bookId, student_id: input.studentId, ...values })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Could not give access to the book. Try again." };
  return { ok: true, id: (data as { id: string }).id };
}

/** The price the checkout uses for a book plan (null = this plan isn't sold). */
export async function bookPlanPrice(bookId: string, plan: BookPlan): Promise<{ price: number; title: string; book: BookRow } | null> {
  const book = await bookById(bookId);
  if (!book || book.status !== "published") return null;
  const found = bookPlans(book).find((p) => p.plan === plan);
  if (!found) return null;
  return { price: found.price, title: book.title, book };
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
