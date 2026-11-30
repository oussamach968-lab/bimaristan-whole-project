"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/server";

async function requireSuperAdmin() {
  const me = await getAppUser();
  if (!me || me.role !== "super_admin") throw new Error("Not authorized.");
  return me;
}

export type GenerateResult =
  | { ok: true; count: number; batchName: string }
  | { ok: false; error: string };

/** Generate N unique tokens for a batch and insert them. */
export async function generateBookTokens(formData: FormData): Promise<GenerateResult> {
  try {
    const me = await requireSuperAdmin();
    const batchName = String(formData.get("batch_name") ?? "").trim();
    const facultyId = String(formData.get("faculty_id") ?? "").trim();
    const yearId = String(formData.get("year_id") ?? "").trim();
    const quantity = Math.min(Math.max(parseInt(String(formData.get("quantity") ?? "1")), 1), 1000);

    if (!batchName || !facultyId || !yearId) return { ok: false, error: "Fill in all fields." };

    const admin = createAdminClient();
    const rows = Array.from({ length: quantity }, () => ({
      token: randomBytes(16).toString("hex"), // 32-char URL-safe hex string
      batch_name: batchName,
      faculty_id: facultyId,
      year_id: yearId,
      created_by: me.id,
    }));

    const { error } = await (admin as unknown as {
      from: (t: string) => { insert: (v: unknown[]) => Promise<{ error: { message: string } | null }> };
    }).from("book_tokens").insert(rows);

    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard/admin/book-tokens");
    return { ok: true, count: quantity, batchName };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

export type BatchSummary = {
  batchName: string;
  facultyName: string;
  yearLabel: string;
  total: number;
  used: number;
  facultyId: string;
  yearId: string;
  createdAt: string;
};

export type TokenRow = {
  id: string;
  token: string;
  status: string;
  usedAt: string | null;
};

/** List all batches with usage counts. */
export async function listBatches(): Promise<BatchSummary[]> {
  const me = await getAppUser();
  if (!me || me.role !== "super_admin") return [];

  const admin = createAdminClient();
  const { data } = await (admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        order: (c: string, o: { ascending: boolean }) => Promise<{ data: unknown }>;
      };
    };
  })
    .from("book_tokens")
    .select("batch_name, faculty_id, year_id, status, created_at, qcm_faculties:faculty_id(name), qcm_years:year_id(label)")
    .order("created_at", { ascending: false });

  const rows = (data ?? []) as {
    batch_name: string; faculty_id: string; year_id: string; status: string; created_at: string;
    qcm_faculties: { name: string } | null; qcm_years: { label: string } | null;
  }[];

  // Group by batch_name.
  const map = new Map<string, BatchSummary>();
  for (const r of rows) {
    const key = `${r.batch_name}||${r.faculty_id}||${r.year_id}`;
    if (!map.has(key)) {
      map.set(key, {
        batchName: r.batch_name,
        facultyName: r.qcm_faculties?.name ?? "—",
        yearLabel: r.qcm_years?.label ?? "—",
        total: 0, used: 0,
        facultyId: r.faculty_id, yearId: r.year_id,
        createdAt: r.created_at,
      });
    }
    const b = map.get(key)!;
    b.total++;
    if (r.status === "used") b.used++;
  }
  return Array.from(map.values());
}

/** Get all tokens for a specific batch (for download). */
export async function getBatchTokens(batchName: string, facultyId: string, yearId: string): Promise<TokenRow[]> {
  const me = await getAppUser();
  if (!me || me.role !== "super_admin") return [];

  const admin = createAdminClient();
  const { data } = await (admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          eq: (k: string, v: string) => {
            eq: (k: string, v: string) => {
              order: (c: string, o: { ascending: boolean }) => Promise<{ data: unknown }>;
            };
          };
        };
      };
    };
  })
    .from("book_tokens")
    .select("id, token, status, used_at")
    .eq("batch_name", batchName).eq("faculty_id", facultyId).eq("year_id", yearId)
    .order("created_at", { ascending: true });

  return ((data ?? []) as { id: string; token: string; status: string; used_at: string | null }[]).map((r) => ({
    id: r.id, token: r.token, status: r.status, usedAt: r.used_at,
  }));
}
