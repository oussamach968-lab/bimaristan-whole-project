"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";

export type PlanResult = { ok: true } | { ok: false; error: string };

export async function createPlan(formData: FormData): Promise<PlanResult> {
  const me = await getAppUser();
  if (!me || !(me.role === "super_admin" || me.role === "admin")) {
    return { ok: false, error: "Not authorized." };
  }

  const facultyId = String(formData.get("faculty_id") ?? "");
  const yearId = String(formData.get("year_id") ?? "");
  const duration = String(formData.get("duration") ?? "");
  const priceRaw = String(formData.get("price") ?? "").trim();

  if (!facultyId || !yearId) return { ok: false, error: "Pick a faculty and year." };
  if (!["1month", "6months", "1year"].includes(duration))
    return { ok: false, error: "Pick a valid duration." };
  const price = Number(priceRaw);
  if (!priceRaw || Number.isNaN(price) || price <= 0)
    return { ok: false, error: "Enter a valid price in DZD." };

  const supabase = await createClient();
  const { error } = await (supabase as unknown as {
    from: (t: string) => { insert: (v: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
  })
    .from("qcm_plans")
    .insert({
      faculty_id: facultyId,
      year_id: yearId,
      duration,
      price,
      created_by: me.id,
    });

  if (error) {
    // unique violation → friendlier message
    if (error.message.includes("duplicate") || error.message.includes("unique"))
      return { ok: false, error: "A plan for this faculty/year/duration already exists." };
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard/admin/plans");
  return { ok: true };
}
