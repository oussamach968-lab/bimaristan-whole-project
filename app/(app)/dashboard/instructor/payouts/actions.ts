"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb, formatDZ, notify } from "@/lib/manual-payments";

export type SentResult = { ok: true } | { ok: false; error: string };

const MAX_PROOF = 4 * 1024 * 1024;

function imageType(b: Uint8Array): { ext: string; mime: string } | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: "webp", mime: "image/webp" };
  return null;
}

/** The instructor says he sent Bimaristan's share (with a reference and, if he wants, a photo). */
export async function markSettlementSent(id: string, formData: FormData): Promise<SentResult> {
  const me = await getAppUser();
  if (!me || me.role !== "instructor") return { ok: false, error: "Only the instructor can do this." };
  if (!UUID_RE.test(id)) return { ok: false, error: "Request not found." };
  const db = adminDb();
  const { data } = await db.from("instructor_settlements").select("id, instructor_id, amount, status").eq("id", id).maybeSingle();
  const s = data as { id: string; instructor_id: string; amount: number | string; status: string } | null;
  if (!s || s.instructor_id !== me.id) return { ok: false, error: "Request not found." };
  if (s.status !== "requested") return { ok: false, error: "This request was already handled." };

  const reference = String(formData.get("reference") ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const file = formData.get("proof");
  let proofPath: string | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_PROOF) return { ok: false, error: "That photo is too big (4 MB at most)." };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const t = imageType(bytes);
    if (!t) return { ok: false, error: "Send a photo or screenshot (JPG, PNG or WebP)." };
    proofPath = `${me.id}/${id}.${t.ext}`;
    const { error: upErr } = await createAdminClient().storage.from("settlement-proofs").upload(proofPath, bytes, { contentType: t.mime, upsert: true });
    if (upErr) return { ok: false, error: "Could not upload the photo. Try again." };
  }
  if (!reference && !proofPath) return { ok: false, error: "Add the transfer reference or a photo of the receipt." };

  const { data: upd } = await db
    .from("instructor_settlements")
    .update({ status: "sent", sent_reference: reference || null, proof_path: proofPath, sent_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "requested")
    .select("id");
  if (((upd ?? []) as unknown[]).length === 0) return { ok: false, error: "This request was already handled." };

  const { data: admins } = await db.from("users").select("id").eq("role", "super_admin");
  await notify(((admins ?? []) as { id: string }[]).map((a) => a.id), {
    kind: "payout_sent",
    title: `${me.full_name?.trim() || "An instructor"} sent ${formatDZ(s.amount)}`,
    body: "Check that it arrived, then confirm it.",
    href: `/dashboard/admin/instructors/${me.id}`,
    key: `paysent:${id}`,
  });
  revalidatePath("/dashboard/instructor/payouts");
  return { ok: true };
}
