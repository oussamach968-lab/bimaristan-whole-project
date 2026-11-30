"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";

type Result = { ok: true } | { ok: false; error: string };

/** Make a moderator a moderator of a faculty (reports + exam blancs of that faculty). Super admin only. */
export async function addFacultyMod(facultyId: string, userId: string): Promise<Result> {
  const me = await getAppUser();
  if (!me || me.role !== "super_admin") return { ok: false, error: "Only a super admin can do this." };
  if (!UUID_RE.test(facultyId) || !UUID_RE.test(userId)) return { ok: false, error: "Something is wrong with this request." };
  const db = adminDb();
  const { data: u } = await db.from("users").select("id, role").eq("id", userId).maybeSingle();
  if ((u as { role: string } | null)?.role !== "mod") return { ok: false, error: "Only a moderator can be added here." };
  const { error } = await db.from("faculty_mods").insert({ faculty_id: facultyId, user_id: userId });
  if (error && !/duplicate|unique/i.test(error.message)) return { ok: false, error: "Could not save. Please try again." };
  revalidatePath("/dashboard/admin/faculty-admins");
  return { ok: true };
}

export async function removeFacultyMod(facultyId: string, userId: string): Promise<Result> {
  const me = await getAppUser();
  if (!me || me.role !== "super_admin") return { ok: false, error: "Only a super admin can do this." };
  if (!UUID_RE.test(facultyId) || !UUID_RE.test(userId)) return { ok: false, error: "Something is wrong with this request." };
  const { error } = await adminDb().from("faculty_mods").delete().eq("faculty_id", facultyId).eq("user_id", userId);
  if (error) return { ok: false, error: "Could not remove. Please try again." };
  revalidatePath("/dashboard/admin/faculty-admins");
  return { ok: true };
}
