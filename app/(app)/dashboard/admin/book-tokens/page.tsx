import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { listBatches } from "./actions";
import { BatchManager } from "./batch-manager";

export const metadata: Metadata = { title: "Book Tokens — Bimaristan Admin" };

export default async function BookTokensPage() {
  await requireRole(["super_admin"]);
  const supabase = await createClient();

  const [{ data: faculties }, { data: years }, batches] = await Promise.all([
    supabase.from("qcm_faculties").select("id, name").order("name"),
    supabase.from("qcm_years").select("id, label, faculty_id").order("sort_order"),
    listBatches(),
  ]);

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://bimaristan.space";

  return (
    <DashboardShell title="Book Tokens" subtitle="Generate QR codes for physical books — each code gives 7 days of QCM access">
      <BatchManager
        faculties={(faculties ?? []) as { id: string; name: string }[]}
        years={((years ?? []) as { id: string; label: string; faculty_id: string }[]).map((y) => ({
          id: y.id, label: y.label, facultyId: y.faculty_id,
        }))}
        initialBatches={batches}
        siteUrl={siteUrl}
      />
    </DashboardShell>
  );
}
