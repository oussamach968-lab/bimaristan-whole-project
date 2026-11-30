import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { getMyNotes, getMyCollections } from "@/lib/notes-loader";
import { NotesView } from "./notes-view";

export const metadata: Metadata = { title: "My Notes — Bimaristan" };

export default async function NotesPage() {
  const user = await requireUser();
  const [groups, collections] = await Promise.all([
    getMyNotes(user.id),
    getMyCollections(user.id),
  ]);
  const allNotes = groups.flatMap((g) => g.notes);

  return (
    <DashboardShell title="My Notes" subtitle="Personal notes from your MCQ sessions">
      <NotesView groups={groups} collections={collections} allNotes={allNotes} />
    </DashboardShell>
  );
}
