"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { slugify } from "@/lib/books";

type Result = { ok: true; id: string } | { ok: false; error: string };
export type PackInput = { title: string; description: string; prices: { exam: string; yearly: string; lifetime: string }; active: boolean; bookIds: string[] };

async function requireAdmin() {
  const me = await getAppUser();
  return me && ["admin", "super_admin"].includes(me.role) ? me : null;
}

function clean(v: PackInput) {
  const title = v.title.trim();
  if (title.length < 2 || title.length > 160) return { ok: false as const, error: "Give the pack a title (2 to 160 letters)." };
  // like a single ebook: a price for each option it is sold with, empty = not offered
  const one = (raw: string) => {
    const t = String(raw ?? "").trim();
    if (t === "") return { ok: true as const, v: null };
    const n = Math.round(Number(t));
    return Number.isFinite(n) && n >= 0 ? { ok: true as const, v: n } : { ok: false as const };
  };
  const e = one(v.prices.exam), y = one(v.prices.yearly), l = one(v.prices.lifetime);
  if (!e.ok || !y.ok || !l.ok) return { ok: false as const, error: "Prices must be numbers (0 or more)." };
  if (e.v === null && y.v === null && l.v === null) return { ok: false as const, error: "Set a price for at least one option (Exam, 1 Year or Lifetime)." };
  const ids = Array.from(new Set(v.bookIds.filter((x) => UUID_RE.test(x))));
  if (ids.length < 2) return { ok: false as const, error: "Choose at least 2 books." };
  if (ids.length > 30) return { ok: false as const, error: "30 books at most in a pack." };
  return { ok: true as const, title, prices: { price_exam: e.v, price_yearly: y.v, price_lifetime: l.v }, ids, description: v.description.trim().slice(0, 3000) || null, active: !!v.active };
}

async function saveItems(packId: string, ids: string[]) {
  const db = adminDb();
  await db.from("book_pack_items").delete().eq("pack_id", packId);
  await db.from("book_pack_items").insert(ids.map((book_id, i) => ({ pack_id: packId, book_id, sort_order: i })));
}

export async function createBookPack(v: PackInput): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  const c = clean(v);
  if (!c.ok) return c;
  const db = adminDb();
  let slug = slugify(c.title) || "pack";
  const { data: taken } = await db.from("book_packs").select("id").eq("slug", slug).maybeSingle();
  if (taken) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  const { data, error } = await db
    .from("book_packs")
    .insert({ title: c.title, slug, description: c.description, ...c.prices, is_active: c.active, created_by: me.id })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Could not save the pack." };
  const id = (data as { id: string }).id;
  await saveItems(id, c.ids);
  revalidatePath("/dashboard/admin/ebook-packs");
  revalidatePath("/dashboard/explore");
  return { ok: true, id };
}

export async function updateBookPack(id: string, v: PackInput): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  if (!UUID_RE.test(id)) return { ok: false, error: "Pack not found." };
  const c = clean(v);
  if (!c.ok) return c;
  const { error } = await adminDb()
    .from("book_packs")
    .update({ title: c.title, description: c.description, ...c.prices, is_active: c.active, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: "Could not save the pack." };
  await saveItems(id, c.ids);
  revalidatePath("/dashboard/admin/ebook-packs");
  revalidatePath("/dashboard/explore");
  return { ok: true, id };
}

export async function deleteBookPack(id: string): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Only admins can do this." };
  if (!UUID_RE.test(id)) return { ok: false, error: "Pack not found." };
  // students who bought it keep their books (they are in book_purchases)
  const { count } = await adminDb().from("book_pack_orders").select("id", { count: "exact", head: true }).eq("pack_id", id);
  if ((count ?? 0) > 0) {
    await adminDb().from("book_packs").update({ is_active: false }).eq("id", id);
    revalidatePath("/dashboard/admin/ebook-packs");
    return { ok: true, id };
  }
  await adminDb().from("book_packs").delete().eq("id", id);
  revalidatePath("/dashboard/admin/ebook-packs");
  revalidatePath("/dashboard/explore");
  return { ok: true, id };
}
