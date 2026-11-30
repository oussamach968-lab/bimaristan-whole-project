import type { UserRole } from "@/lib/supabase/types";

export type SidebarUser = {
  name: string;
  role: string;
  rawRole: UserRole | null;
  avatarUrl: string | null;
};

export const ROLE_LABEL: Record<UserRole, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  mod: "Moderator",
  instructor: "Instructor",
  student: "Medical student",
};

/** What the sidebar shows for a user row. */
export function toSidebarUser(u: {
  full_name?: string | null;
  email?: string | null;
  role?: UserRole | null;
  avatar_url?: string | null;
}): SidebarUser {
  return {
    name: u.full_name?.trim() || u.email || "User",
    role: u.role ? ROLE_LABEL[u.role] ?? "" : "",
    rawRole: u.role ?? null,
    avatarUrl: u.avatar_url ?? null,
  };
}
