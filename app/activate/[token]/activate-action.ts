"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";

export type ActivateResult =
  | { ok: true; facultyName: string; yearLabel: string }
  | { ok: false; error: string };

/** Redeem a book token — grants 7 days of QCM access. */
export async function activateToken(token: string): Promise<ActivateResult> {
  const supabase = await createClient();

  // Must be logged in.
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  const admin = createAdminClient();

  // Look up the token.
  const { data: tok } = await (admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          maybeSingle: <T>() => Promise<{ data: T | null }>;
        };
      };
    };
  })
    .from("book_tokens")
    .select("id, status, faculty_id, year_id, qcm_faculties:faculty_id(name), qcm_years:year_id(label)")
    .eq("token", token)
    .maybeSingle<{
      id: string; status: string; faculty_id: string; year_id: string;
      qcm_faculties: { name: string } | null;
      qcm_years: { label: string } | null;
    }>();

  if (!tok) return { ok: false, error: "This code doesn't exist. Check the link and try again." };
  if (tok.status === "used") return { ok: false, error: "This code has already been used." };

  // Check if the user already has an active subscription for this faculty + year.
  const now = new Date().toISOString();
  const { data: existingSub } = await supabase
    .from("qcm_subscriptions")
    .select("id")
    .eq("user_id", user.id)
    .eq("faculty_id", tok.faculty_id)
    .eq("year_id", tok.year_id)
    .eq("status", "active")
    .gt("expires_at", now)
    .limit(1)
    .maybeSingle();
  if (existingSub) return { ok: false, error: "You already have an active subscription for this year." };

  // Mark the token used.
  const { error: tokErr } = await (admin as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => {
        eq: (k: string, v: string) => Promise<{ error: { message: string } | null }>;
      };
    };
  })
    .from("book_tokens")
    .update({ status: "used", used_by: user.id, used_at: now })
    .eq("id", tok.id);
  if (tokErr) return { ok: false, error: tokErr.message };

  // Create the 7-day subscription.
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { error: subErr } = await (admin as unknown as {
    from: (t: string) => { insert: (v: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
  })
    .from("qcm_subscriptions")
    .insert({
      user_id: user.id,
      plan_id: null,        // book tokens are not tied to a plan
      faculty_id: tok.faculty_id,
      year_id: tok.year_id,
      status: "active",
      amount: 0,
      starts_at: now,
      expires_at: expires,
    });
  if (subErr) {
    // Roll back token usage if subscription insert fails.
    await (admin as unknown as {
      from: (t: string) => {
        update: (v: Record<string, unknown>) => {
          eq: (k: string, v: string) => Promise<{ error: unknown }>;
        };
      };
    })
      .from("book_tokens")
      .update({ status: "unused", used_by: null, used_at: null })
      .eq("id", tok.id);
    return { ok: false, error: subErr.message };
  }

  return {
    ok: true,
    facultyName: tok.qcm_faculties?.name ?? "—",
    yearLabel: tok.qcm_years?.label ?? "—",
  };
}
