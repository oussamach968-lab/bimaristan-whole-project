"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import type { AdPlacement, AdRow } from "@/lib/ads";

export type AdAdminResult = { ok: true; id?: string } | { ok: false; error: string };

async function requireAdmin() {
  const me = await getAppUser();
  if (!me || !["admin", "super_admin"].includes(me.role)) return { ok: false as const, error: "Only admins can manage ads." };
  return { ok: true as const, me };
}

function refresh() {
  revalidatePath("/dashboard/admin/ads");
  revalidatePath("/dashboard");
  revalidatePath("/exam-calculator", "layout");
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function readForm(fd: FormData) {
  const clean = (k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max) || null;
  const advertiser = clean("advertiser", 120);
  if (!advertiser) return { ok: false as const, error: "Write the advertiser's name." };
  let link = clean("link_url", 1000);
  if (!link) return { ok: false as const, error: "Add the link people go to when they click the ad." };
  if (!/^https?:\/\//i.test(link)) link = `https://${link}`;
  try {
    const u = new URL(link);
    if (!["http:", "https:"].includes(u.protocol) || !u.hostname.includes(".")) throw new Error();
  } catch {
    return { ok: false as const, error: "The link doesn't look right (e.g. https://example.com)." };
  }
  const placements = fd.getAll("placements").map(String).filter((p): p is AdPlacement => p === "dashboard" || p === "exam_calculator");
  if (!placements.length) return { ok: false as const, error: "Choose where the ad is shown." };
  const starts = clean("starts_at", 10);
  const ends = clean("ends_at", 10);
  if ((starts && !DATE.test(starts)) || (ends && !DATE.test(ends))) return { ok: false as const, error: "Check the dates." };
  if (starts && ends && ends < starts) return { ok: false as const, error: "The end date is before the start date." };
  return {
    ok: true as const,
    row: {
      advertiser,
      title: clean("title", 160),
      link_url: link,
      placements: Array.from(new Set(placements)),
      starts_at: starts,
      ends_at: ends,
      active: fd.get("active") === "1",
    },
  };
}

async function upload(file: FormDataEntryValue | null, adId: string): Promise<{ ok: true; path: string | null } | { ok: false; error: string }> {
  if (!(file instanceof File) || file.size === 0) return { ok: true, path: null };
  const ext = { "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg", "image/gif": "gif" }[file.type];
  if (!ext) return { ok: false, error: "The picture must be JPG, PNG, WebP or GIF." };
  if (file.size > 2.5 * 1024 * 1024) return { ok: false, error: "Each picture must be smaller than 2.5 MB." };
  const path = `${adId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await createAdminClient().storage.from("ad-images").upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (error) return { ok: false, error: "Could not upload the picture. Try again." };
  return { ok: true, path };
}

async function saveImages(id: string, fd: FormData, old: Pick<AdRow, "image_path" | "image_mobile_path"> | null): Promise<AdAdminResult> {
  const wide = await upload(fd.get("image"), id);
  if (!wide.ok) return wide;
  const mobile = await upload(fd.get("image_mobile"), id);
  if (!mobile.ok) return mobile;
  const patch: Record<string, string | null> = {};
  const gone: string[] = [];
  if (wide.path) {
    patch.image_path = wide.path;
    if (old?.image_path) gone.push(old.image_path);
  }
  if (mobile.path) {
    patch.image_mobile_path = mobile.path;
    if (old?.image_mobile_path) gone.push(old.image_mobile_path);
  } else if (fd.get("remove_mobile") === "1" && old?.image_mobile_path) {
    patch.image_mobile_path = null;
    gone.push(old.image_mobile_path);
  }
  if (Object.keys(patch).length) await adminDb().from("ads").update(patch).eq("id", id);
  if (gone.length) await createAdminClient().storage.from("ad-images").remove(gone).catch(() => null);
  return { ok: true };
}

export async function createAd(fd: FormData): Promise<AdAdminResult> {
  const a = await requireAdmin();
  if (!a.ok) return a;
  const f = readForm(fd);
  if (!f.ok) return f;
  const img = fd.get("image");
  if (!(img instanceof File) || img.size === 0) return { ok: false, error: "Add the ad picture." };
  const { data, error } = await adminDb().from("ads").insert({ ...f.row, created_by: a.me.id }).select("id").single();
  if (error || !data) return { ok: false, error: "Could not save the ad." };
  const id = (data as { id: string }).id;
  const s = await saveImages(id, fd, null);
  if (!s.ok) {
    await adminDb().from("ads").delete().eq("id", id);
    return s;
  }
  refresh();
  return { ok: true, id };
}

export async function updateAd(id: string, fd: FormData): Promise<AdAdminResult> {
  const a = await requireAdmin();
  if (!a.ok) return a;
  if (!UUID_RE.test(id)) return { ok: false, error: "Ad not found." };
  const { data: old } = await adminDb().from("ads").select("image_path, image_mobile_path").eq("id", id).maybeSingle();
  if (!old) return { ok: false, error: "Ad not found." };
  const f = readForm(fd);
  if (!f.ok) return f;
  const { error } = await adminDb().from("ads").update({ ...f.row, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: "Could not save the ad." };
  const s = await saveImages(id, fd, old as Pick<AdRow, "image_path" | "image_mobile_path">);
  if (!s.ok) return s;
  refresh();
  return { ok: true, id };
}

export async function setAdActive(id: string, active: boolean): Promise<AdAdminResult> {
  const a = await requireAdmin();
  if (!a.ok) return a;
  if (!UUID_RE.test(id)) return { ok: false, error: "Ad not found." };
  await adminDb().from("ads").update({ active, updated_at: new Date().toISOString() }).eq("id", id);
  refresh();
  return { ok: true };
}

/** How long each ad stays before the next one (one setting for every ad place). */
export async function setAdRotateSeconds(seconds: number): Promise<AdAdminResult> {
  const a = await requireAdmin();
  if (!a.ok) return a;
  const n = Math.round(Number(seconds));
  if (!Number.isFinite(n) || n < 3 || n > 120) return { ok: false, error: "Choose between 3 and 120 seconds." };
  const { error } = await adminDb().from("site_settings").upsert({ key: "ad_rotate_seconds", value: n, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) return { ok: false, error: "Could not save." };
  refresh();
  return { ok: true };
}

export async function deleteAd(id: string): Promise<AdAdminResult> {
  const a = await requireAdmin();
  if (!a.ok) return a;
  if (!UUID_RE.test(id)) return { ok: false, error: "Ad not found." };
  const { data } = await adminDb().from("ads").select("image_path, image_mobile_path").eq("id", id).maybeSingle();
  const row = data as Pick<AdRow, "image_path" | "image_mobile_path"> | null;
  await adminDb().from("ads").delete().eq("id", id);
  const files = [row?.image_path, row?.image_mobile_path].filter((x): x is string => !!x);
  if (files.length) await createAdminClient().storage.from("ad-images").remove(files).catch(() => null);
  refresh();
  return { ok: true };
}
