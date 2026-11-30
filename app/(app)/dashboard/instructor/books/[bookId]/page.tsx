import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { UUID_RE, getAccount, methodsOf } from "@/lib/manual-payments";
import { MAX_CHAPTER_MB, bookById, canEditBook, chaptersOf, coverUrl } from "@/lib/books";
import { BookForm } from "../book-form";
import { CoverUploader } from "../cover-uploader";
import { ChaptersManager } from "../chapters-manager";
import { PublishPanel } from "../publish-panel";

export const metadata: Metadata = { title: "Edit book — Bimaristan" };

export default async function EditBookPage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const me = await requireRole(["instructor", "admin", "super_admin"]);
  if (!UUID_RE.test(bookId)) notFound();
  const book = await bookById(bookId);
  if (!book || !canEditBook(me, book)) notFound();
  const [chapters, account] = await Promise.all([chaptersOf(book.id), getAccount(book.instructor_id ?? me.id)]);
  const num = (v: number | string | null) => (v === null || v === "" ? null : Number(v));

  return (
    <DashboardShell title={book.title} subtitle="Edit book">
      <Link href="/dashboard/instructor/books" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← My books</Link>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <ChaptersManager bookId={book.id} chapters={chapters.map((c) => ({ id: c.id, title: c.title, sizeBytes: c.sizeBytes, isFreePreview: c.isFreePreview }))} maxMb={MAX_CHAPTER_MB} />
          <BookForm
            hasPaymentAccount={methodsOf(account).length > 0}
            defaultAuthor={book.author_name}
            initial={{
              id: book.id,
              title: book.title,
              authorName: book.author_name,
              description: book.description,
              studyYear: book.study_year,
              kind: book.kind,
              language: book.language,
              priceExam: num(book.price_exam),
              priceYearly: num(book.price_yearly),
              priceLifetime: num(book.price_lifetime),
              examDurationDays: book.exam_duration_days,
              paymentMethods: book.payment_methods ?? undefined,
            }}
          />
        </div>
        <div className="flex flex-col gap-6">
          <PublishPanel bookId={book.id} status={book.status} rejectReason={book.reject_reason} autoPublish={me.role === "admin" || me.role === "super_admin"} slug={book.slug} />
          <CoverUploader bookId={book.id} cover={coverUrl(book)} />
        </div>
      </div>
    </DashboardShell>
  );
}
