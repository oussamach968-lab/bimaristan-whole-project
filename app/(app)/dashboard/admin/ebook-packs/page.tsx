import type { Metadata } from "next";
import Link from "next/link";
import { Library, Plus } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { allBookPacks } from "@/lib/book-packs";
import { BOOK_PLAN_LABEL } from "@/lib/books";

export const metadata: Metadata = { title: "Ebook packs — Bimaristan" };
export const dynamic = "force-dynamic";
const dzd = (n: number) => `${Math.round(n).toLocaleString("en-US")} DZD`;

export default async function EbookPacksAdmin() {
  await requireRole(["super_admin", "admin"]);
  const packs = await allBookPacks();
  const { data: o } = packs.length ? await adminDb().from("book_pack_orders").select("pack_id, amount").eq("status", "paid") : { data: [] };
  const orders = (o ?? []) as { pack_id: string; amount: number | string }[];
  return (
    <DashboardShell title="Ebook packs" subtitle="Several ebooks sold together at one price">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/admin" className="text-sm font-medium text-qcm-blue">← Admin</Link>
        <Link href="/dashboard/admin/ebook-packs/new" className="inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white" data-testid="bpack-new"><Plus className="size-4" aria-hidden /> New pack</Link>
      </div>
      {packs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-qcm-line p-10 text-center dark:border-white/15">
          <Library className="mx-auto size-10 text-qcm-muted" aria-hidden />
          <p className="mt-3 font-medium text-foreground">No ebook packs yet</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-qcm-line dark:border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-black/5 text-left text-xs uppercase text-qcm-muted dark:bg-white/5">
              <tr><th className="px-3 py-2">Pack</th><th className="px-3 py-2">Books</th><th className="px-3 py-2">Prices</th><th className="px-3 py-2 text-right">Sold</th></tr>
            </thead>
            <tbody>
              {packs.map((p) => {
                const mine = orders.filter((x) => x.pack_id === p.id);
                return (
                  <tr key={p.id} className="border-t border-qcm-line dark:border-white/10" data-testid="bpack-row">
                    <td className="px-3 py-2"><Link href={`/dashboard/admin/ebook-packs/${p.id}`} className="font-semibold text-qcm-blue">{p.title}</Link>{!p.active && <span className="ml-2 rounded bg-black/5 px-1.5 text-xs text-qcm-muted">not on sale</span>}</td>
                    <td className="px-3 py-2">{p.books.length}</td>
                    <td className="px-3 py-2" data-testid="bpack-prices">{p.plans.length ? p.plans.map((x) => `${BOOK_PLAN_LABEL[x.plan]} ${dzd(x.price)}`).join(" · ") : <span className="text-red-700">no price set</span>}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{mine.length} · {dzd(mine.reduce((s, x) => s + Number(x.amount), 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </DashboardShell>
  );
}
