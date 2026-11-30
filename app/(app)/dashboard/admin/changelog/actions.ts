"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";

type Result = { ok: true } | { ok: false; error: string };

async function requireAdmin() {
  const me = await getAppUser();
  return me && ["admin", "super_admin"].includes(me.role) ? me : null;
}

export async function addChangelogPost(title: string, body: string, date: string | null): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  const t = title.trim();
  if (t.length < 2 || t.length > 160) return { ok: false, error: "Write a title (2 to 160 letters)." };
  const at = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T09:00:00+01:00`).toISOString() : new Date().toISOString();
  const { error } = await adminDb().from("changelog_posts").insert({ title: t, body: body.trim().slice(0, 4000) || null, published_at: at, created_by: me.id });
  if (error) return { ok: false, error: "Could not save." };
  revalidatePath("/changelog");
  revalidatePath("/dashboard/admin/changelog");
  return { ok: true };
}

export async function deleteChangelogPost(id: string): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  if (!UUID_RE.test(id)) return { ok: false, error: "Not found." };
  await adminDb().from("changelog_posts").delete().eq("id", id);
  revalidatePath("/changelog");
  revalidatePath("/dashboard/admin/changelog");
  return { ok: true };
}
