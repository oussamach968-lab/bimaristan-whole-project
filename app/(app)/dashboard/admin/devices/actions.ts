"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { listUserDevices, type DeviceRow } from "@/lib/devices";

async function requireAdmin() {
  const me = await getAppUser();
  if (!me || !(me.role === "super_admin" || me.role === "admin")) return null;
  return me;
}

export type LookupResult =
  | { ok: true; userId: string; name: string; devices: DeviceRow[] }
  | { ok: false; error: string };

/** Find a student by email and list their devices. */
export async function findUserDevices(email: string): Promise<LookupResult> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Not authorized." };

  const clean = email.trim().toLowerCase();
  if (!clean) return { ok: false, error: "Enter an email." };

  const admin = createAdminClient();
  const { data: user } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { ilike: (k: string, v: string) => { maybeSingle: <T>() => Promise<{ data: T | null }> } } };
  })
    .from("users").select("id, full_name, email").ilike("email", clean)
    .maybeSingle<{ id: string; full_name: string | null; email: string }>();

  if (!user) return { ok: false, error: "No user found with that email." };

  const devices = await listUserDevices(user.id);
  return { ok: true, userId: user.id, name: user.full_name || user.email, devices };
}

/** Remove a device (frees a slot so the student can sign in on a new one). */
export async function removeDevice(deviceRowId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireAdmin();
  if (!me) return { ok: false, error: "Not authorized." };

  const admin = createAdminClient();
  const { error } = await (admin as unknown as {
    from: (t: string) => { delete: () => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> } };
  })
    .from("user_devices").delete().eq("id", deviceRowId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/dashboard/admin/devices");
  return { ok: true };
}
