"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { isIsoDate, isUuid } from "@/lib/leaderboard-types";

type DbError = { code?: string; message: string } | null;
type Db = {
  from: (t: string) => {
    update: (v: Record<string, unknown>) => {
      eq: (k: string, val: boolean | string) => Promise<{ error: DbError }>;
    };
    insert: (v: Record<string, unknown>) => Promise<{ error: DbError }>;
    delete: () => { eq: (k: string, val: string) => Promise<{ error: DbError }> };
  };
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: DbError }>;
};

/**
 * Authorization is enforced twice: here (admin / super_admin only) and again by
 * the database — settings, seasons and group switches are writable only through
 * is_super_admin() policies, and the finalize function re-checks the role.
 * Nothing here can delete or edit a finalized result.
 */
async function adminDb(): Promise<{ ok: true; db: Db } | { ok: false; error: string }> {
  const me = await getAppUser();
  if (!me || (me.role !== "super_admin" && me.role !== "admin")) {
    return { ok: false, error: "You don't have permission to manage the leaderboard." };
  }
  return { ok: true, db: (await createClient()) as unknown as Db };
}

function friendly(error: DbError): { ok: true } | { ok: false; error: string } {
  if (!error) {
    revalidatePath("/dashboard/admin/leaderboard");
    revalidatePath("/dashboard/leaderboard");
    return { ok: true };
  }
  if (error.code === "23505") return { ok: false, error: "That already exists." };
  if (error.code === "23514") return { ok: false, error: error.message };
  if (error.code === "42501") return { ok: false, error: "You don't have permission to do that." };
  return { ok: false, error: "Couldn't save. Please try again." };
}

export async function saveSettings(input: {
  enabled: boolean;
  crossUniversityEnabled: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (typeof input.enabled !== "boolean" || typeof input.crossUniversityEnabled !== "boolean") {
    return { ok: false, error: "Invalid settings." };
  }
  const { error } = await a.db
    .from("leaderboard_settings")
    .update({
      enabled: input.enabled,
      cross_university_enabled: input.crossUniversityEnabled,
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  return friendly(error);
}

export async function addSeason(input: {
  label: string;
  startsOn: string;
  endsOn: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const a = await adminDb();
  if (!a.ok) return a;
  const label = typeof input.label === "string" ? input.label.trim().replace(/\s+/g, " ") : "";
  if (!label || label.length > 40) return { ok: false, error: "Enter a name like 2026/2027." };
  if (!isIsoDate(input.startsOn) || !isIsoDate(input.endsOn)) {
    return { ok: false, error: "Enter valid start and end dates." };
  }
  if (input.endsOn <= input.startsOn) {
    return { ok: false, error: "The end date must be after the start date." };
  }
  const { error } = await a.db.from("leaderboard_seasons").insert({
    label,
    starts_on: input.startsOn,
    ends_on: input.endsOn,
  });
  return friendly(error);
}

export async function setSeasonActive(
  id: string,
  isActive: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(id) || typeof isActive !== "boolean") return { ok: false, error: "Invalid request." };
  const { error } = await a.db.from("leaderboard_seasons").update({ is_active: isActive }).eq("id", id);
  return friendly(error);
}

/** Switch a group (program year) on or off. "On" = no row in leaderboard_disabled_groups. */
export async function setGroupEnabled(
  programYearId: string,
  enabled: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  const a = await adminDb();
  if (!a.ok) return a;
  if (!isUuid(programYearId) || typeof enabled !== "boolean") {
    return { ok: false, error: "Invalid request." };
  }
  if (enabled) {
    const { error } = await a.db
      .from("leaderboard_disabled_groups")
      .delete()
      .eq("program_year_id", programYearId);
    return friendly(error);
  }
  const { error } = await a.db
    .from("leaderboard_disabled_groups")
    .insert({ program_year_id: programYearId });
  // Already switched off = fine.
  if (error?.code === "23505") return friendly(null);
  return friendly(error);
}

export type FinalizeSummary = {
  periodLabel: string;
  created: number;
  alreadyDone: number;
  noScores: number;
};

/** Freeze a finished period for every group. Refused by the database if it has not ended. */
export async function finalizePeriod(input: {
  kind: "month" | "year";
  refDate: string;
}): Promise<{ ok: true; summary: FinalizeSummary } | { ok: false; error: string }> {
  const a = await adminDb();
  if (!a.ok) return a;
  if ((input.kind !== "month" && input.kind !== "year") || !isIsoDate(input.refDate)) {
    return { ok: false, error: "Choose a period." };
  }
  const { data, error } = await a.db.rpc("leaderboard_finalize_period", {
    p_kind: input.kind,
    p_ref: input.refDate,
  });
  if (error) {
    if (error.code === "23514" || error.code === "42501") {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Couldn't finalize. Please try again." };
  }
  const d = (data ?? {}) as Record<string, unknown>;
  revalidatePath("/dashboard/admin/leaderboard");
  revalidatePath("/dashboard/leaderboard");
  return {
    ok: true,
    summary: {
      periodLabel: String(d.period_label ?? ""),
      created: Number(d.created) || 0,
      alreadyDone: Number(d.already_done) || 0,
      noScores: Number(d.no_scores) || 0,
    },
  };
}
