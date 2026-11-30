"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";

import { adminDb } from "@/lib/manual-payments";
import { B2B_KINDS, B2B_PRICES, B2B_SHORT, WILAYAS, BUSINESS_TYPES, dzd, upfrontPrice, type B2BKind } from "@/lib/b2b";
import { addDays, todayStr } from "@/lib/b2b-db";

export type B2BInput = {
  kind: string;
  fullName: string;
  email: string;
  phone: string;
  wilaya: string;
  businessType: string;
  socials: string;
  messenger: string;
  message?: string;
  quantity?: number | null;
  days?: string[];
  website?: string; // honeypot: must stay empty
};
export type B2BResult = { ok: true; id: string; price: number } | { ok: false; error: string; takenDays?: string[] };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Public: anyone can send a request (no account). The admin is notified and handles it. */
export async function submitB2BRequest(input: B2BInput): Promise<B2BResult> {
  if (input.website) return { ok: false, error: "Please try again." };
  const kind = String(input.kind) as B2BKind;
  if (!B2B_KINDS.includes(kind)) return { ok: false, error: "Choose what you want to do." };
  const t = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const fullName = t(input.fullName, 120);
  const email = t(input.email, 200).toLowerCase();
  const phone = t(input.phone, 30).replace(/[^\d+ ]/g, "");
  const wilaya = t(input.wilaya, 60);
  const businessType = t(input.businessType, 120);
  const socials = t(input.socials, 600);
  const messenger = t(input.messenger, 200);
  const message = t(input.message, 2000) || null;
  if (fullName.length < 2) return { ok: false, error: "Write your full name." };
  if (!EMAIL.test(email)) return { ok: false, error: "Write a valid email." };
  if (phone.replace(/\D/g, "").length < 9) return { ok: false, error: "Write a valid phone number." };
  if (!WILAYAS.includes(wilaya)) return { ok: false, error: "Choose your wilaya." };
  if (businessType.length < 2) return { ok: false, error: "Choose your type of business." };
  if (socials.length < 3) return { ok: false, error: "Add your business pages (Facebook, Instagram, website…)." };
  if (messenger.length < 3) return { ok: false, error: "Add your personal Telegram or WhatsApp." };

  let quantity: number | null = null;
  if (kind === "instructor" || kind === "ebook" || kind === "academy") {
    quantity = Math.floor(Number(input.quantity));
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 500) return { ok: false, error: kind === "ebook" ? "How many ebooks?" : "How many courses?" };
    if (kind === "academy" && quantity < B2B_PRICES.academy.minCourses) return { ok: false, error: `An academy needs at least ${B2B_PRICES.academy.minCourses} courses.` };
  }

  const db = adminDb();
  // a little protection against spam: 3 requests per email and 6 per connection per day
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim();
  const ipHash = ip ? createHash("sha256").update(`b2b:${ip}`).digest("hex").slice(0, 32) : null;
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: recent } = await db.from("b2b_requests").select("email, ip_hash").gte("created_at", since);
  const rows = (recent ?? []) as { email: string; ip_hash: string | null }[];
  if (rows.filter((r) => r.email.toLowerCase() === email).length >= 3 || (ipHash && rows.filter((r) => r.ip_hash === ipHash).length >= 6)) {
    return { ok: false, error: "You already sent several requests today. We will contact you soon." };
  }

  // promotion days: open, in the future, still free
  let days: string[] = [];
  let examDays = 0;
  if (kind === "promote") {
    days = Array.from(new Set((input.days ?? []).map(String).filter((d) => DATE.test(d)))).sort();
    if (!days.length) return { ok: false, error: "Choose at least one day on the calendar." };
    if (days.length > 60) return { ok: false, error: "Choose 60 days at most per request." };
    const first = addDays(todayStr(), 1);
    if (days.some((d) => d < first)) return { ok: false, error: "Choose days from tomorrow on." };
    const { data: open } = await db.from("promo_days").select("day, is_exam").in("day", days);
    const openRows = (open ?? []) as { day: string; is_exam: boolean }[];
    if (openRows.length !== days.length) return { ok: false, error: "Some days are not open for ads any more. Please choose again." };
    examDays = openRows.filter((r) => r.is_exam).length;
  }
  const price = upfrontPrice(kind, { quantity, days: days.length - examDays, examDays });

  const { data: ins, error } = await db
    .from("b2b_requests")
    .insert({ kind, full_name: fullName, email, phone, wilaya, business_type: businessType, socials, messenger, message, quantity, days: days.length ? days : null, estimated_price: price, ip_hash: ipHash })
    .select("id")
    .single();
  if (error || !ins) return { ok: false, error: "Could not send your request. Please try again." };
  const id = (ins as { id: string }).id;

  if (kind === "promote") {
    const taken: string[] = [];
    for (const day of days) {
      const { error: e } = await db.from("promo_day_holds").insert({ day, request_id: id });
      if (e) taken.push(day);
    }
    if (taken.length) {
      await db.from("promo_day_holds").delete().eq("request_id", id);
      await db.from("b2b_requests").delete().eq("id", id);
      return { ok: false, error: "Someone just took some of these days. Please choose other days.", takenDays: taken };
    }
  }

  // tell the admins
  try {
    const { data: admins } = await db.from("users").select("id").in("role", ["super_admin", "admin"]).eq("status", "active");
    const list = ((admins ?? []) as { id: string }[]).map((a) => ({
      user_id: a.id,
      kind: "b2b_request",
      title: `New business request: ${fullName}`,
      body: `${B2B_SHORT[kind]} · ${wilaya.replace(/^\d+ - /, "")} · ${dzd(price)}`,
      href: `/dashboard/admin/b2b/${id}`,
      data: { request_id: id, kind },
      dedupe_key: `b2b:${id}`,
    }));
    if (list.length) await db.from("user_notifications").insert(list);
  } catch {
    /* the request is saved anyway */
  }
  return { ok: true, id, price };
}

export async function businessTypesFor(kind: B2BKind) {
  return BUSINESS_TYPES[kind];
}
