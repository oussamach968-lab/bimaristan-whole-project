"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";

export type PackResult = { ok: true; id?: string } | { ok: false; error: string };

async function requireSuperAdmin() {
  const me = await getAppUser();
  if (!me) return { ok: false as const, error: "Not signed in." };
  if (me.role !== "super_admin")
    return { ok: false as const, error: "Only a super admin can manage packs." };
  return { ok: true as const, userId: me.id };
}

type DB = {
  from: (t: string) => {
    insert: (v: unknown) => {
      select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> };
    } & Promise<{ error: { message: string } | null }>;
    update: (v: Record<string, unknown>) => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
    delete: () => { eq: (k: string, val: string) => Promise<{ error: { message: string } | null }> };
  };
};

/** Create a pack with a title, price, optional thumbnail, and chosen courses. */
export async function createPack(
  title: string,
  price: number,
  thumbnailUrl: string,
  courseIds: string[]
): Promise<PackResult> {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth;
  if (!title.trim()) return { ok: false, error: "Pack title is required." };

  const admin = createAdminClient();
  const db = admin as unknown as DB;

  const { data, error } = await db
    .from("course_packs")
    .insert({
      title: title.trim(),
      price: Math.max(0, Number(price) || 0),
      thumbnail_url: thumbnailUrl.trim() || null,
      created_by: auth.userId,
    })
    .select("id")
    .single<{ id: string }>();
  if (error || !data) return { ok: false, error: error?.message ?? "Could not create pack." };

  if (courseIds.length) {
    const rows = courseIds.map((cid) => ({ pack_id: data.id, course_id: cid }));
    const { error: itErr } = await db.from("course_pack_items").insert(rows);
    if (itErr) return { ok: false, error: itErr.message };
  }

  revalidatePath("/dashboard/admin/packs");
  revalidatePath("/dashboard/explore");
  return { ok: true, id: data.id };
}

/** Replace a pack's course list. */
export async function setPackCourses(packId: string, courseIds: string[]): Promise<PackResult> {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth;
  const admin = createAdminClient();
  const db = admin as unknown as DB;

  await db.from("course_pack_items").delete().eq("pack_id", packId);
  if (courseIds.length) {
    const rows = courseIds.map((cid) => ({ pack_id: packId, course_id: cid }));
    const { error } = await db.from("course_pack_items").insert(rows);
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath("/dashboard/admin/packs");
  revalidatePath("/dashboard/explore");
  return { ok: true };
}

/** Update pack title/price/thumbnail/active. */
export async function updatePack(
  packId: string,
  fields: { title?: string; price?: number; thumbnailUrl?: string; isActive?: boolean }
): Promise<PackResult> {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth;
  const patch: Record<string, unknown> = {};
  if (fields.title !== undefined) patch.title = fields.title.trim();
  if (fields.price !== undefined) patch.price = Math.max(0, Number(fields.price) || 0);
  if (fields.thumbnailUrl !== undefined) patch.thumbnail_url = fields.thumbnailUrl.trim() || null;
  if (fields.isActive !== undefined) patch.is_active = fields.isActive;

  const admin = createAdminClient();
  const { error } = await (admin as unknown as DB).from("course_packs").update(patch).eq("id", packId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/packs");
  revalidatePath("/dashboard/explore");
  return { ok: true };
}

/** Delete a pack (and its items via cascade). */
export async function deletePack(packId: string): Promise<PackResult> {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth;
  const admin = createAdminClient();
  const { error } = await (admin as unknown as DB).from("course_packs").delete().eq("id", packId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/admin/packs");
  revalidatePath("/dashboard/explore");
  return { ok: true };
}
