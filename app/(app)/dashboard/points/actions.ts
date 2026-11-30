"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { looseClient } from "@/lib/loose-db";

export type RedeemResult = { ok: true; code: string; percent: number } | { ok: false; error: string };

/** Turn points into a personal discount code for the MCQ subscription. */
export async function redeemPoints(points: number): Promise<RedeemResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (me.role !== "student") return { ok: false, error: "Only students collect study points." };
  const { data, error } = await (await looseClient()).rpc("study_points_redeem", { p_points: Math.round(Number(points)) });
  if (error || !data) return { ok: false, error: "Could not create the code. Please try again." };
  const r = data as { ok: boolean; error?: string; code?: string; percent?: number };
  if (!r.ok || !r.code) return { ok: false, error: r.error ?? "Could not create the code." };
  revalidatePath("/dashboard/points");
  revalidatePath("/dashboard");
  return { ok: true, code: r.code, percent: Number(r.percent) };
}
