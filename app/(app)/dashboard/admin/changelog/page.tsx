import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { DeletePost, PostForm } from "./post-form";

export const metadata: Metadata = { title: "What's new — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function ChangelogAdmin() {
  await requireRole(["super_admin", "admin"]);
  const { data } = await adminDb().from("changelog_posts").select("id, title, body, published_at").order("published_at", { ascending: false }).limit(100);
  const posts = (data ?? []) as { id: string; title: string; body: string | null; published_at: string }[];
  return (
    <DashboardShell title="What's new" subtitle="The public changelog page">
      <div className="mb-4 flex flex-wrap gap-4">
        <Link href="/dashboard/admin" className="text-sm font-medium text-qcm-blue">← Admin</Link>
        <Link href="/changelog" className="text-sm font-medium text-qcm-blue" target="_blank">Open the public page →</Link>
      </div>
      <p className="mb-4 max-w-3xl text-sm text-qcm-muted">
        The page shows by itself, every week, how many MCQs were added (per module), how many reported questions were corrected, and the new ebooks, courses and ebook packs.
        Write an update here for anything else (a new feature, an event, a prize…).
      </p>
      <div className="grid max-w-3xl gap-4">
        <PostForm />
        {posts.length > 0 && (
          <ul className="divide-y divide-qcm-line rounded-xl border border-qcm-line bg-card dark:divide-white/10 dark:border-white/10">
            {posts.map((p) => (
              <li key={p.id} className="flex items-start gap-3 p-4" data-testid="cl-row">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-foreground">{p.title}</p>
                  <p className="text-xs text-qcm-muted">{new Date(p.published_at).toLocaleDateString("fr-DZ")}{new Date(p.published_at) > new Date() ? " · scheduled" : ""}</p>
                  {p.body && <p className="mt-1 line-clamp-2 text-sm text-foreground/80">{p.body}</p>}
                </div>
                <DeletePost id={p.id} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}
