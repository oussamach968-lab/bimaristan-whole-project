import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole, getAppUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import type { AppUser } from "@/lib/supabase/types";
import { CreateStaffForm } from "./create-staff-form";
import { StaffRowItem } from "./staff-row";
import { getAccounts } from "@/lib/manual-payments";

export const metadata: Metadata = {
  title: "Team — Bimaristan Admin",
};

/** Super-admin-only: create, edit, and remove Mods / Instructors. */
export default async function AdminUsersPage() {
  await requireRole(["super_admin", "admin"]);
  const me = await getAppUser();

  const supabase = await createClient();
  const { data: staff } = await supabase
    .from("users")
    .select("id, full_name, email, role, status, created_at")
    .in("role", ["super_admin", "admin", "mod", "instructor"])
    .neq("status", "deleted")
    .order("created_at", { ascending: false });

  const rows = (staff ?? []) as Pick<
    AppUser,
    "id" | "full_name" | "email" | "role" | "status" | "created_at"
  >[];

  const canManage = me?.role === "super_admin";
  const accounts = canManage ? await getAccounts(rows.map((r) => r.id)) : new Map();

  return (
    <DashboardShell title="Team Management">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Staff list */}
        <section>
          <h2 className="text-xl font-semibold text-foreground">
            Team members ({rows.length})
          </h2>
          {!canManage && (
            <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/60">
              Only a super admin can edit or remove team members.
            </p>
          )}
          <div className="mt-4 overflow-hidden rounded-xl border border-qcm-line bg-card dark:border-white/10">
            {rows.length === 0 ? (
              <p className="p-6 text-sm text-qcm-muted dark:text-foreground/60">
                No staff yet. Create your first mod or instructor →
              </p>
            ) : (
              <ul className="divide-y divide-qcm-line dark:divide-white/10">
                {rows.map((u) =>
                  canManage ? (
                    <StaffRowItem
                      key={u.id}
                      isSelf={u.id === me?.id}
                      account={accounts.get(u.id) ? { holderName: accounts.get(u.id)!.holderName, baridimobRip: accounts.get(u.id)!.baridimobRip ?? "", ccpNumber: accounts.get(u.id)!.ccpNumber ?? "", ccpKey: accounts.get(u.id)!.ccpKey ?? "" } : null}
                      row={{
                        id: u.id,
                        fullName: u.full_name,
                        email: u.email,
                        role: u.role,
                        status: u.status,
                      }}
                    />
                  ) : (
                    <li key={u.id} className="flex items-center justify-between gap-4 p-4">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {u.full_name || "—"}
                        </p>
                        <p className="truncate text-xs text-qcm-muted dark:text-foreground/60">
                          {u.email}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-black/5 px-3 py-1 text-xs font-semibold capitalize dark:bg-white/10">
                        {u.role}
                      </span>
                    </li>
                  )
                )}
              </ul>
            )}
          </div>
        </section>

        {/* Create form */}
        <CreateStaffForm />
      </div>
    </DashboardShell>
  );
}
