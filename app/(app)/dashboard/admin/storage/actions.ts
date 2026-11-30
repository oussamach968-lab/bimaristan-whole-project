"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { deleteAllCopies, mb } from "@/lib/storage-cleanup";

export async function cleanSavedCopies(): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const me = await getAppUser();
  if (!me || me.role !== "super_admin") return { ok: false, error: "Only a super admin can do this." };
  try {
    const r = await deleteAllCopies();
    revalidatePath("/dashboard/admin/storage");
    return { ok: true, message: `Deleted ${r.files} saved copies (${mb(r.bytes)} freed).` };
  } catch {
    return { ok: false, error: "The cleanup stopped. Run it again: it continues where it stopped." };
  }
}
