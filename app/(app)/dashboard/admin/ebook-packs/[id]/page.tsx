import Link from "next/link";
import { notFound } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { UUID_RE } from "@/lib/manual-payments";
import { bookPackById } from "@/lib/book-packs";
import { PackForm } from "../pack-form";
import { bookOptions } from "../books";

export const dynamic = "force-dynamic";

export default async function EditEbookPack({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["super_admin", "admin"]);
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const pack = await bookPackById(id);
  if (!pack) notFound();
  return (
    <DashboardShell title={pack.title} subtitle="Ebook pack">
      <div className="mb-4 flex flex-wrap gap-4">
        <Link href="/dashboard/admin/ebook-packs" className="text-sm font-medium text-qcm-blue">← Ebook packs</Link>
        {pack.active && <Link href={`/dashboard/ebook-packs/${pack.slug}`} className="text-sm font-medium text-qcm-blue">See it as a student →</Link>}
      </div>
      <PackForm
        books={await bookOptions()}
        pack={{ id: pack.id, title: pack.title, description: pack.description, prices: Object.fromEntries(pack.plans.map((p) => [p.plan, p.price])), active: pack.active, bookIds: pack.books.map((b) => b.id) }}
      />
    </DashboardShell>
  );
}
