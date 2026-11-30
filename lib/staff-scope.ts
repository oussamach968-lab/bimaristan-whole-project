import "server-only";

import { adminDb } from "@/lib/manual-payments";

/**
 * Which faculties a staff member looks after (question reports, exam blancs).
 *  super_admin -> "all"
 *  admin       -> faculties on the "Faculty responsibles" page
 *  mod         -> faculties they moderate (same page, Moderators list)
 * Others / inactive accounts -> none.
 */
export async function staffFaculties(me: { id: string; role: string; status?: string | null }): Promise<"all" | string[]> {
  if (me.role === "super_admin") return "all";
  if (me.status && me.status !== "active") return [];
  const table = me.role === "admin" ? "faculty_admins" : me.role === "mod" ? "faculty_mods" : null;
  if (!table) return [];
  const { data } = await adminDb().from(table).select("faculty_id").eq("user_id", me.id);
  return ((data ?? []) as { faculty_id: string }[]).map((r) => r.faculty_id);
}

export const inStaffScope = (scope: "all" | string[], facultyId: string | null | undefined) =>
  scope === "all" || (!!facultyId && scope.includes(facultyId));
