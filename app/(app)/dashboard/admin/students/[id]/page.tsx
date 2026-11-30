import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { getPlanOptions, getStudentDetail, type StudentAudit } from "@/lib/admin-students";
import { dateOnly, dzd, durationLabel, methodLabel, STATUS_LABEL } from "@/lib/admin-money-format";
import { SubscriptionTools, WalletAdjust, GrantForm } from "./student-tools";

export const metadata: Metadata = { title: "Student — Bimaristan Admin" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TXN_LABEL: Record<string, string> = {
  card_redeem: "Card redemption",
  deposit: "Deposit",
  course_purchase: "Course purchase",
  subscription_payment: "Subscription",
  refund: "Refund",
  adjustment: "Adjustment",
};

function chipClass(status: string): string {
  switch (status) {
    case "active":
      return "bg-qcm-teal/10 text-qcm-teal";
    case "canceled":
      return "bg-red-500/10 text-destructive";
    case "pending":
      return "bg-amber-500/10 text-amber-600 dark:text-amber-400";
    default:
      return "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-foreground/60";
  }
}

/** One plain sentence per audit row. */
function describe(a: StudentAudit): string {
  const d = a.details as Record<string, unknown>;
  const reason = d.reason ? ` — “${String(d.reason)}”` : "";
  switch (a.action) {
    case "wallet_credit":
      return `Added ${dzd(d.amount as number)} to the wallet${reason}`;
    case "wallet_debit":
      return `Took ${dzd(d.amount as number)} from the wallet${reason}`;
    case "subscription_refund":
      return `Refunded ${dzd(d.amount as number)} to the wallet${d.canceled ? " and canceled the subscription" : ""}${reason}`;
    case "subscription_grant":
      return `Gave a free subscription until ${dateOnly(d.expires_at as string)}${reason}`;
    case "subscription_edit": {
      const bits: string[] = [];
      if (d.new_status) bits.push(`status → ${String(d.new_status)}`);
      if (d.new_expires_at) bits.push(`ends ${dateOnly(d.new_expires_at as string)}`);
      if (d.new_plan_id) bits.push("plan changed");
      return `Edited a subscription (${bits.join(", ") || "no change"})${reason}`;
    }
    default:
      return a.action;
  }
}

export default async function AdminStudentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["super_admin", "admin"]);
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const [res, plans] = await Promise.all([getStudentDetail(id), getPlanOptions()]);
  if (!res.ok) notFound();
  const { profile, wallet, subscriptions, transactions, audit, viewerRole } = res.data;
  const canMoney = viewerRole === "super_admin";

  return (
    <DashboardShell title="Student">
      <Link href="/dashboard/admin/students" className="inline-flex items-center gap-1.5 text-sm font-medium text-qcm-blue hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All students
      </Link>

      <header className="mt-4 rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="student-header">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-2xl font-semibold text-foreground">{profile.fullName || "—"}</h2>
            <p className="mt-1 break-all text-sm text-qcm-muted dark:text-foreground/70">
              {profile.email || "no email"}
              {profile.phone ? ` · ${profile.phone}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-black/5 px-3 py-1 capitalize dark:bg-white/10">{profile.role}</span>
            <span className={`rounded-full px-3 py-1 capitalize ${profile.status === "active" ? "bg-qcm-teal/10 text-qcm-teal" : "bg-red-500/10 text-destructive"}`}>
              {profile.status}
            </span>
          </div>
        </div>
        <dl className="mt-4 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-qcm-muted dark:text-foreground/60">University</dt>
            <dd className="font-medium text-foreground">{profile.university || "Not set"}</dd>
          </div>
          <div>
            <dt className="text-qcm-muted dark:text-foreground/60">Year</dt>
            <dd className="font-medium text-foreground">{[profile.discipline, profile.year].filter(Boolean).join(" · ") || "Not set"}</dd>
          </div>
          <div>
            <dt className="text-qcm-muted dark:text-foreground/60">Joined</dt>
            <dd className="font-medium text-foreground">{dateOnly(profile.createdAt)}</dd>
          </div>
        </dl>
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* ---------------- Subscriptions ---------------- */}
        <section aria-labelledby="subs-h">
          <h3 id="subs-h" className="text-lg font-semibold text-foreground">
            QCM subscriptions ({subscriptions.length})
          </h3>
          <div className="mt-3 space-y-3" data-testid="subs-list">
            {subscriptions.length === 0 && (
              <p className="rounded-xl border border-qcm-line bg-card p-5 text-sm text-qcm-muted dark:border-white/10 dark:text-foreground/60">
                This student has never had a subscription.
              </p>
            )}
            {subscriptions.map((s) => (
              <article key={s.subId} className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10" data-testid="sub-card" data-sub-id={s.subId}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">
                      {s.university} · {s.year ?? "—"}
                    </p>
                    <p className="text-sm text-qcm-muted dark:text-foreground/60">
                      {durationLabel(s.duration)} · paid by {methodLabel(s.method).toLowerCase()} · {dzd(s.amount)}
                      {s.refunded > 0 ? ` (refunded ${dzd(s.refunded)})` : ""}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${chipClass(s.status)}`} data-testid="sub-status">
                    {STATUS_LABEL[s.status] ?? s.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-foreground">
                  {dateOnly(s.startsAt)} <span className="text-qcm-muted">→</span> <strong>{dateOnly(s.expiresAt)}</strong>
                </p>
                <SubscriptionTools
                  userId={profile.id}
                  sub={{
                    subId: s.subId,
                    status: s.status,
                    rawStatus: s.rawStatus,
                    expiresAt: s.expiresAt,
                    amount: s.amount,
                    refunded: s.refunded,
                  }}
                  plans={plans}
                  canMoney={canMoney}
                />
              </article>
            ))}
          </div>

          <GrantForm userId={profile.id} plans={plans} />
        </section>

        {/* ---------------- Wallet + history ---------------- */}
        <aside className="space-y-6">
          <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10" aria-labelledby="wallet-h">
            <h3 id="wallet-h" className="text-lg font-semibold text-foreground">
              Wallet
            </h3>
            <p className="mt-1 text-3xl font-semibold text-foreground" data-testid="wallet-balance">
              {dzd(wallet?.balance ?? 0)}
            </p>
            {!wallet && <p className="text-sm text-qcm-muted dark:text-foreground/60">No wallet yet (it is created on the first credit).</p>}
            {canMoney ? (
              <WalletAdjust userId={profile.id} balance={wallet?.balance ?? 0} />
            ) : (
              <p className="mt-3 rounded-lg bg-black/5 p-3 text-sm text-qcm-muted dark:bg-white/10 dark:text-foreground/60">
                Only a super admin can change wallet balances or refund payments.
              </p>
            )}

            <h4 className="mt-6 text-sm font-semibold text-foreground">Recent movements</h4>
            {transactions.length === 0 ? (
              <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/60">Nothing yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-qcm-line text-sm dark:divide-white/10" data-testid="txn-list">
                {transactions.map((t) => (
                  <li key={t.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">{TXN_LABEL[t.type] ?? t.type}</p>
                      <p className="break-words text-xs text-qcm-muted dark:text-foreground/60">
                        {dateOnly(t.createdAt)}
                        {t.description ? ` · ${t.description}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 font-semibold ${t.amount >= 0 ? "text-qcm-teal" : "text-foreground"}`}>
                      {t.amount > 0 ? "+" : t.amount < 0 ? "−" : ""}
                      {Math.abs(t.amount).toLocaleString("en-US")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10" aria-labelledby="audit-h">
            <h3 id="audit-h" className="text-lg font-semibold text-foreground">
              Admin actions on this student
            </h3>
            {audit.length === 0 ? (
              <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/60">No admin has changed anything yet.</p>
            ) : (
              <ul className="mt-3 space-y-3 text-sm" data-testid="audit-list">
                {audit.map((a) => (
                  <li key={a.id}>
                    <p className="text-foreground">{describe(a)}</p>
                    <p className="text-xs text-qcm-muted dark:text-foreground/60">
                      {a.admin} · {dateOnly(a.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </DashboardShell>
  );
}
