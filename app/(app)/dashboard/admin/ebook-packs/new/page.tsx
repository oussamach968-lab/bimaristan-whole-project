import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { PackForm } from "../pack-form";
import { bookOptions } from "../books";

export const dynamic = "force-dynamic";

export default async function NewEbookPack() {
  await requireRole(["super_admin", "admin"]);
  return (
    <DashboardShell title="New ebook pack" subtitle="Choose the books and one price">
      <Link href="/dashboard/admin/ebook-packs" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← Ebook packs</Link>
      <PackForm books={await bookOptions()} />
    </DashboardShell>
  );
}
