import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getAccount, methodsOf } from "@/lib/manual-payments";
import { BookForm } from "../book-form";

export const metadata: Metadata = { title: "New book — Bimaristan" };

export default async function NewBookPage() {
  const me = await requireRole(["instructor", "admin", "super_admin"]);
  const hasAccount = methodsOf(await getAccount(me.id)).length > 0;
  return (
    <DashboardShell title="New book" subtitle="Step 1: the details">
      <Link href="/dashboard/instructor/books" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← My books</Link>
      <div className="max-w-3xl">
        <BookForm hasPaymentAccount={hasAccount} defaultAuthor={me.full_name ?? ""} />
        <p className="mt-3 text-sm text-qcm-muted dark:text-foreground/60">Next you add the cover and the chapters.</p>
      </div>
    </DashboardShell>
  );
}
