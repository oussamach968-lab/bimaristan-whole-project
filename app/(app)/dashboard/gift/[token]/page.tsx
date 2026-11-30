import type { Metadata } from "next";
import { Gift } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { adminDb } from "@/lib/manual-payments";
import { T } from "@/components/i18n/lang-provider";
import { DURATION_LABEL, type PlanDuration } from "@/lib/subscription-types";
import { ClaimButton } from "./claim-button";

export const metadata: Metadata = { title: "A gift for you — Bimaristan" };
export const dynamic = "force-dynamic";

export default async function GiftPage({ params }: { params: Promise<{ token: string }> }) {
  const me = await requireUser();
  const { token } = await params;
  const db = adminDb();
  const { data } = /^[a-z0-9]{10,40}$/.test(token)
    ? await db.from("ambassador_grants").select("id, ambassador_id, duration, seats, used, active, expires_at").eq("token", token).maybeSingle()
    : { data: null };
  const g = data as { id: string; ambassador_id: string; duration: PlanDuration; seats: number; used: number; active: boolean; expires_at: string | null } | null;
  let who = "";
  let mine = false;
  if (g) {
    const { data: u } = await db.from("users").select("full_name").eq("id", g.ambassador_id).maybeSingle();
    who = (u as { full_name: string | null } | null)?.full_name?.trim() || "An ambassador";
    const { data: use } = await db.from("ambassador_grant_uses").select("student_id").eq("grant_id", g.id).eq("student_id", me.id).maybeSingle();
    mine = !!use;
  }
  const expired = !!g?.expires_at && g.expires_at < new Date().toISOString().slice(0, 10);
  const left = g ? Math.max(0, g.seats - g.used) : 0;
  const open = !!g && g.active && !expired && left > 0;
  return (
    <DashboardShell title="A gift for you" subtitle="MCQ subscription">
      <section className="mx-auto max-w-lg rounded-2xl border border-qcm-line bg-card p-6 text-center dark:border-white/10" data-testid="gift-card">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600"><Gift className="size-7" aria-hidden /></span>
        {!g ? (
          <p className="mt-4 font-semibold text-foreground" data-testid="gift-state" data-state="invalid"><T>This link is not valid.</T></p>
        ) : mine ? (
          <p className="mt-4 font-semibold text-foreground" data-testid="gift-state" data-state="used"><T>You already used this link. Enjoy your MCQs!</T></p>
        ) : (
          <>
            <p className="mt-4 text-lg font-bold text-foreground">{who}</p>
            <p className="mt-1 text-foreground">
              <T>offers you a free MCQ subscription:</T> <strong><T>{DURATION_LABEL[g.duration]}</T></strong>
            </p>
            <p className="mt-2 text-sm text-qcm-muted" data-testid="gift-left">
              {left} / {g.seats} <T>left</T>
            </p>
            {open ? <ClaimButton token={token} /> : (
              <p className="mt-4 font-semibold text-foreground" data-testid="gift-state" data-state="closed">
                {expired ? <T>This link has expired.</T> : left === 0 ? <T>All the subscriptions of this link were taken.</T> : <T>This link is not valid any more.</T>}
              </p>
            )}
          </>
        )}
      </section>
    </DashboardShell>
  );
}
