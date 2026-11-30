import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MessageCircle, Phone } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import { B2B_PRICES, B2B_TITLE, dzd, type B2BKind } from "@/lib/b2b";
import { StatusPanel } from "./status-panel";

export const metadata: Metadata = { title: "Business request — Bimaristan" };

type Req = { id: string; kind: B2BKind; full_name: string; email: string; phone: string; wilaya: string; business_type: string; socials: string; messenger: string; message: string | null; quantity: number | null; days: string[] | null; estimated_price: number; status: string; admin_note: string | null; created_at: string; handled_at: string | null };

/** Turn "https://…" in the socials text into links. */
function Links({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s,;]+)/g);
  return <>{parts.map((p, i) => (/^https?:\/\//.test(p) ? <a key={i} href={p} target="_blank" rel="noreferrer noopener" className="break-all text-qcm-blue underline">{p}</a> : <span key={i}>{p}</span>))}</>;
}

export default async function B2BRequestPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["super_admin", "admin"]);
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const db = adminDb();
  const { data } = await db.from("b2b_requests").select("*").eq("id", id).maybeSingle();
  const r = data as Req | null;
  if (!r) notFound();
  let examDays = new Set<string>();
  if (r.days?.length) {
    const { data: pd } = await db.from("promo_days").select("day, is_exam").in("day", r.days);
    examDays = new Set(((pd ?? []) as { day: string; is_exam: boolean }[]).filter((d) => d.is_exam).map((d) => String(d.day).slice(0, 10)));
  }
  const phoneDigits = r.phone.replace(/\D/g, "");
  const wa = phoneDigits ? `https://wa.me/${phoneDigits.startsWith("0") ? `213${phoneDigits.slice(1)}` : phoneDigits}` : null;
  const tg = r.messenger.match(/@([A-Za-z0-9_]{4,})/)?.[1];
  const row = (label: string, value: React.ReactNode) => (
    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-3 border-t border-qcm-line py-2 text-sm first:border-t-0 dark:border-white/10">
      <dt className="text-qcm-muted">{label}</dt>
      <dd className="min-w-0 break-words text-foreground">{value}</dd>
    </div>
  );
  return (
    <DashboardShell title={r.full_name} subtitle={B2B_TITLE[r.kind]}>
      <Link href="/dashboard/admin/b2b" className="mb-4 inline-block text-sm font-medium text-qcm-blue">← Business requests</Link>
      <div className="grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
        <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="b2b-detail">
          <div className="mb-3 flex flex-wrap gap-2">
            <a href={`mailto:${r.email}`} className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-3 py-1.5 text-sm font-semibold dark:border-white/15"><Mail className="size-4" /> Email</a>
            <a href={`tel:${r.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-3 py-1.5 text-sm font-semibold dark:border-white/15"><Phone className="size-4" /> Call</a>
            {wa && <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-3 py-1.5 text-sm font-semibold dark:border-white/15"><MessageCircle className="size-4" /> WhatsApp</a>}
            {tg && <a href={`https://t.me/${tg}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-3 py-1.5 text-sm font-semibold dark:border-white/15"><MessageCircle className="size-4" /> Telegram</a>}
          </div>
          <dl>
            {row("Status", <span className="font-semibold capitalize" data-testid="b2b-detail-status">{r.status}</span>)}
            {row("Email", r.email)}
            {row("Phone", r.phone)}
            {row("Telegram / WhatsApp", r.messenger)}
            {row("Wilaya", r.wilaya)}
            {row("Type of business", r.business_type)}
            {row("Business pages", <Links text={r.socials} />)}
            {r.quantity ? row(r.kind === "ebook" ? "Ebooks" : "Courses", r.quantity) : null}
            {r.days?.length
              ? row(
                  "Days",
                  <span className="flex flex-wrap gap-1" data-testid="b2b-detail-days">
                    {r.days.map((d) => {
                      const day = String(d).slice(0, 10);
                      return <span key={day} className={`rounded px-1.5 py-0.5 font-mono text-xs ${examDays.has(day) ? "bg-amber-100 text-amber-800" : "bg-black/5 dark:bg-white/10"}`}>{day}{examDays.has(day) ? " (exam)" : ""}</span>;
                    })}
                  </span>
                )
              : null}
            {row("Price (list)", <span className="font-semibold">{dzd(r.estimated_price)}</span>)}
            {r.kind !== "promote" ? row("Our share of sales", `${r.kind === "ebook" ? B2B_PRICES.ebook.sharePct : r.kind === "academy" ? B2B_PRICES.academy.sharePct : B2B_PRICES.instructor.sharePct}%`) : null}
            {r.message ? row("Message", <span className="whitespace-pre-wrap">{r.message}</span>) : null}
            {row("Sent", new Date(r.created_at).toLocaleString("fr-DZ"))}
          </dl>
        </section>
        <StatusPanel id={r.id} status={r.status} note={r.admin_note} kind={r.kind} />
      </div>
    </DashboardShell>
  );
}
