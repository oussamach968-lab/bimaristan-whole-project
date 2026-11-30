import "server-only";
import { adminDb } from "@/lib/manual-payments";

export async function bookOptions() {
  const { data } = await adminDb()
    .from("books")
    .select("id, title, author_name, status, price_exam, price_yearly, price_lifetime")
    .in("status", ["published", "pending_review", "draft"])
    .order("title");
  const n = (v: unknown) => (v === null || v === undefined || v === "" ? null : Math.round(Number(v)));
  return ((data ?? []) as { id: string; title: string; author_name: string; status: string; price_exam: unknown; price_yearly: unknown; price_lifetime: unknown }[])
    .sort((a, b) => (a.status === "published" ? 0 : 1) - (b.status === "published" ? 0 : 1))
    .map((b) => ({ id: b.id, title: b.title, author: b.author_name, status: b.status, price: { exam: n(b.price_exam), yearly: n(b.price_yearly), lifetime: n(b.price_lifetime) } }));
}
