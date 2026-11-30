"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";

type R = { ok: true } | { ok: false; error: string };

export async function createCollection(name: string, noteIds: string[]): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Not signed in." };
  if (!name.trim()) return { ok: false, error: "Give this collection a name." };
  if (noteIds.length === 0) return { ok: false, error: "Select at least one note." };

  const supabase = await createClient();
  const { data: col, error } = await (supabase as unknown as { from: (t: string) => { insert: (v: Record<string, unknown>) => { select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> } } } }).from("note_collections").insert({ user_id: me.id, name: name.trim() }).select("id").single<{ id: string }>();
  if (error || !col) return { ok: false, error: error?.message ?? "Failed." };

  await (supabase as unknown as { from: (t: string) => { insert: (v: unknown[]) => Promise<unknown> } }).from("note_collection_items").insert(noteIds.map((nid) => ({ collection_id: col.id, note_id: nid })));

  revalidatePath("/dashboard/notes");
  return { ok: true, id: col.id };
}

export async function deleteCollection(colId: string): Promise<R> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Not signed in." };
  const supabase = await createClient();
  await supabase.from("note_collection_items").delete().eq("collection_id", colId);
  await supabase.from("note_collections").delete().eq("id", colId).eq("user_id", me.id);
  revalidatePath("/dashboard/notes");
  return { ok: true };
}

export async function deleteNote(noteId: string): Promise<R> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Not signed in." };
  const supabase = await createClient();
  await supabase.from("qcm_notes").delete().eq("id", noteId).eq("user_id", me.id);
  revalidatePath("/dashboard/notes");
  return { ok: true };
}
