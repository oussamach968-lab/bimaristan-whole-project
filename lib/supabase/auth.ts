import { cache } from "react";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import type { AppUser, UserRole } from "@/lib/supabase/types";

/** The signed-in app user row (incl. role), or null. Server-side. */
export const getAppUser = cache(async function getAppUser(): Promise<AppUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("users")
    .select("*")
    .eq("id", user.id)
    .single<AppUser>();

  return data ?? null;
});

/** Require a signed-in user; redirect to /login otherwise. */
export async function requireUser(): Promise<AppUser> {
  const appUser = await getAppUser();
  if (!appUser) redirect("/login");
  return appUser;
}

/** Require one of the given roles; redirect to /dashboard if not allowed. */
export async function requireRole(
  roles: UserRole[],
  redirectTo = "/dashboard"
): Promise<AppUser> {
  const appUser = await requireUser();
  if (!roles.includes(appUser.role)) redirect(redirectTo);
  return appUser;
}

/** Convenience role checks. */
export const isAdmin = (role: UserRole) =>
  role === "super_admin" || role === "admin";
export const isStaff = (role: UserRole) =>
  ["super_admin", "admin", "mod", "instructor"].includes(role);

/** Where to land a user after login, based on their role. */
export function landingPathForRole(role: UserRole): string {
  switch (role) {
    case "super_admin":
    case "admin":
      return "/dashboard/admin";
    case "mod":
      return "/dashboard/admin/content";
    case "instructor":
      return "/dashboard/instructor";
    default:
      return "/dashboard";
  }
}
