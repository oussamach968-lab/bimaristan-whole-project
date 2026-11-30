import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { BookDetail } from "@/components/books/book-detail";
import { requireUser } from "@/lib/supabase/auth";
import { buyerCount } from "@/lib/buyer-counts";
import { adminDb, methodsOf, resolveCoursePayee, PAYMENT_WAYS } from "@/lib/manual-payments";
import { BOOK_KIND_LABEL, bookAccess, bookBySlug, bookPlans, chaptersOf, coverUrl, isFreeBook } from "@/lib/books";

export const metadata: Metadata = { title: "Ebook — Bimaristan" };

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const me = await requireUser();
  const book = await bookBySlug(decodeURIComponent(slug));
  if (!book) notFound();
  const access = await bookAccess(me, book);
  if (book.status !== "published" && !access.editor) notFound();
  const [chapters, buyers] = await Promise.all([chaptersOf(book.id), buyerCount("book", book.id)]);
  const free = isFreeBook(book);
  const ways = book.payment_methods ?? [...PAYMENT_WAYS];
  const manual = !access.full && !free && ways.includes("manual") ? methodsOf((await resolveCoursePayee(book.instructor_id))?.account ?? null) : [];
  let openPaymentId: string | null = null;
  if (!access.full) {
    const { data } = await adminDb()
      .from("manual_payments")
      .select("id")
      .eq("student_id", me.id)
      .eq("kind", "book")
      .eq("book_id", book.id)
      .in("status", ["awaiting_proof", "submitted"])
      .limit(1);
    openPaymentId = ((data ?? []) as { id: string }[])[0]?.id ?? null;
  }

  return (
    <DashboardShell title="Ebook" subtitle={book.title}>
      <BookDetail
        book={{
          id: book.id,
          slug: book.slug,
          title: book.title,
          author: book.author_name,
          description: book.description,
          cover: coverUrl(book),
          year: book.study_year,
          kind: BOOK_KIND_LABEL[book.kind],
          language: book.language,
          examDays: book.exam_duration_days,
          plans: bookPlans(book),
          free,
          published: book.status === "published",
        }}
        chapters={chapters.map((c) => ({ id: c.id, title: c.title, free: c.isFreePreview, hasFile: c.hasFile, sizeBytes: c.sizeBytes }))}
        buyers={buyers}
        access={{ full: access.full, editor: access.editor, plan: access.plan, expiresAt: access.expiresAt, expired: access.expired }}
        payment={{ slickpay: ways.includes("slickpay"), wallet: ways.includes("wallet"), manual, openPaymentId }}
        watermark={access.editor ? null : me.email ?? me.phone ?? null}
      />
    </DashboardShell>
  );
}
