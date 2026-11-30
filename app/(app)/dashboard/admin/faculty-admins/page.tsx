import type { Metadata } from "next";
import Link from "next/link";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb, getAccounts, methodsOf } from "@/lib/manual-payments";
import { FacultyCard } from "./faculty-card";
import { FacultyMods } from "./faculty-mods";

export const metadata: Metadata = { title: "Faculty responsibles — Bimaristan Admin" };
export const dynamic = "force-dynamic";

export default async function FacultyAdminsPage() {
  await requireRole(["super_admin"]);
  const db = adminDb();
  const [{ data: fs }, { data: fa }, { data: us }, { data: fm }, { data: ms }] = await Promise.all([
    db.from("qcm_faculties").select("id, name, sort_order").order("sort_order", { ascending: true }),
    db.from("faculty_admins").select("faculty_id, user_id, created_at").order("created_at", { ascending: true }),
    db.from("users").select("id, full_name, email").eq("role", "admin").neq("status", "deleted"),
    db.from("faculty_mods").select("faculty_id, user_id, created_at").order("created_at", { ascending: true }),
    db.from("users").select("id, full_name, email").eq("role", "mod").neq("status", "deleted"),
  ]);
  const modLinks = (fm ?? []) as { faculty_id: string; user_id: string }[];
  const modUsers = (ms ?? []) as { id: string; full_name: string | null; email: string | null }[];
  const modName = new Map(modUsers.map((m) => [m.id, m.full_name || m.email || "Moderator"]));
  const modOptions = modUsers.map((m) => ({ id: m.id, name: modName.get(m.id)! }));
  const faculties = (fs ?? []) as { id: string; name: string }[];
  const links = (fa ?? []) as { faculty_id: string; user_id: string }[];
  const admins = (us ?? []) as { id: string; full_name: string | null; email: string | null }[];
  const nameOf = new Map(admins.map((a) => [a.id, a.full_name || a.email || "Admin"]));
  const accounts = await getAccounts(admins.map((a) => a.id));
  const options = admins.map((a) => ({ id: a.id, name: nameOf.get(a.id)! }));

  return (
    <DashboardShell title="Faculty responsibles" subtitle="Who handles each faculty">
      <div className="mx-auto max-w-3xl">
        <p className="mb-4 text-sm text-qcm-muted dark:text-muted-foreground">
          The responsible admin of a faculty receives the BaridiMob / CCP payments of its MCQ subscriptions and checks them. An admin
          who is not responsible for a faculty doesn&apos;t see its payments. The responsible admins and the moderators of a faculty
          fix its reported questions and make its exam blancs (only for that faculty). You always see everything.
          Admins are created on the <Link href="/dashboard/admin/users" className="font-medium text-qcm-blue underline">Team</Link> page.
        </p>
        {faculties.length === 0 ? (
          <p className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15">No faculties yet.</p>
        ) : (
          <ul className="flex flex-col gap-3" data-testid="faculty-list">
            {faculties.map((f) => (
              <FacultyCard
                key={f.id}
                facultyId={f.id}
                name={f.name}
                options={options}
                responsibles={links
                  .filter((l) => l.faculty_id === f.id && nameOf.has(l.user_id))
                  .map((l) => ({ id: l.user_id, name: nameOf.get(l.user_id)!, hasAccount: methodsOf(accounts.get(l.user_id) ?? null).length > 0 }))}
              >
                <FacultyMods
                  facultyId={f.id}
                  name={f.name}
                  options={modOptions}
                  mods={modLinks.filter((l) => l.faculty_id === f.id && modName.has(l.user_id)).map((l) => ({ id: l.user_id, name: modName.get(l.user_id)! }))}
                />
              </FacultyCard>
            ))}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}
