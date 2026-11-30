import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getAppUser } from "@/lib/supabase/auth";
import { redirect } from "next/navigation";
import {
  getMySubscriptions,
  getAllActiveSubscriptions,
  getMyPurchasedCourses,
} from "@/lib/subscriptions-view-loader";
import { SubscriptionActions } from "./subscription-actions";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Subscriptions — Bimaristan" };

function fmt(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";
}

export default async function SubscriptionsPage() {
  const me = await getAppUser();
  if (!me) redirect("/login");

  const isSuperAdmin = me.role === "super_admin";

  if (isSuperAdmin) {
    const subs = await getAllActiveSubscriptions();
    return (
      <DashboardShell title="Subscriptions" subtitle="All active student subscriptions">
        <div className="overflow-hidden rounded-xl border border-qcm-line bg-card dark:border-white/10">
          <div className="border-b border-qcm-line px-6 py-3 dark:border-white/10">
            <h2 className="text-sm font-semibold text-foreground"><T>Active subscriptions (</T>{subs.length})</h2>
          </div>
          {subs.length === 0 ? (
            <p className="p-6 text-sm text-qcm-muted dark:text-foreground/60"><T>No active subscriptions.</T></p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-black/[0.02] text-qcm-muted dark:bg-white/5 dark:text-foreground/60">
                  <tr>
                    <th className="px-6 py-2.5 font-medium"><T>Student</T></th>
                    <th className="px-4 py-2.5 font-medium"><T>Faculty</T></th>
                    <th className="px-4 py-2.5 font-medium"><T>Year</T></th>
                    <th className="px-4 py-2.5 font-medium"><T>Started</T></th>
                    <th className="px-6 py-2.5 font-medium"><T>Expires</T></th>
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.id} className="border-t border-qcm-line dark:border-white/10">
                      <td className="px-6 py-3 font-medium text-foreground"><T>{s.student}</T></td>
                      <td className="px-4 py-3 text-foreground"><T>{s.faculty}</T></td>
                      <td className="px-4 py-3 text-foreground"><T>{s.year}</T></td>
                      <td className="px-4 py-3 text-qcm-muted dark:text-foreground/60"><T>{fmt(s.startedAt)}</T></td>
                      <td className="px-6 py-3 text-foreground"><T>{fmt(s.expiresAt)}</T></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </DashboardShell>
    );
  }

  // Student view
  const [subs, courses] = await Promise.all([
    getMySubscriptions(me.id),
    getMyPurchasedCourses(me.id),
  ]);
  const current = subs.find((s) => s.isCurrent) ?? null;

  return (
    <DashboardShell title="Subscriptions" subtitle="Your subscriptions & purchases">
      {/* Current subscription */}
      <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
        <h2 className="text-lg font-semibold text-foreground"><T>Current subscription</T></h2>
        {current ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-qcm-teal/15 px-3 py-1 text-sm font-semibold text-qcm-teal">
              <CheckCircle2 className="size-4" /> <T>Active</T>
            </span>
            <p className="text-sm text-foreground"><T>{current.faculty}</T> · <T>{current.year}</T></p>
            <p className="text-sm text-qcm-muted dark:text-foreground/60"><T>Started </T><T>{fmt(current.startedAt)}</T></p>
            <p className="text-sm font-medium text-foreground"><T>Expires </T><T>{fmt(current.expiresAt)}</T></p>
          </div>
        ) : (
          <div className="mt-3 flex items-center justify-between gap-4">
            <p className="text-sm text-qcm-muted dark:text-foreground/60"><T>You don&apos;t have an active subscription.</T></p>
            <Link href="/dashboard/subscribe" className="rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white hover:bg-qcm-blue/90">
              <T>Subscribe</T>
            </Link>
          </div>
        )}
      </section>

      {/* History */}
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-foreground"><T>History</T></h2>
        <div className="mt-3 overflow-hidden rounded-xl border border-qcm-line bg-card dark:border-white/10">
          {subs.length === 0 ? (
            <p className="p-6 text-sm text-qcm-muted dark:text-foreground/60"><T>No subscriptions yet.</T></p>
          ) : (
            <ul className="divide-y divide-qcm-line dark:divide-white/10">
              {subs.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-6 py-3">
                  <div>
                    <p className="text-sm font-medium text-foreground"><T>{s.faculty}</T> · <T>{s.year}</T></p>
                    <p className="text-xs text-qcm-muted dark:text-foreground/60">
                      <T>{fmt(s.startedAt)}</T> → <T>{fmt(s.expiresAt)}</T> · <T>{s.amount.toLocaleString()}</T> <T>DZD</T>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                      s.isCurrent ? "bg-qcm-teal/15 text-qcm-teal" : s.status === "pending" ? "bg-amber-500/15 text-amber-600" : "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-muted-foreground"
                    }`}>
                      {s.isCurrent ? <CheckCircle2 className="size-3.5" /> : <Clock className="size-3.5" />}
                      {s.isCurrent ? <T>{"Active"}</T> : s.status}
                    </span>
                    {s.status === "pending" && <SubscriptionActions subId={s.id} role={me.role} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Purchased courses */}
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-foreground"><T>My courses</T></h2>
        <div className="mt-3 overflow-hidden rounded-xl border border-qcm-line bg-card dark:border-white/10">
          {courses.length === 0 ? (
            <p className="p-6 text-sm text-qcm-muted dark:text-foreground/60"><T>You haven&apos;t enrolled in any courses yet.</T></p>
          ) : (
            <ul className="divide-y divide-qcm-line dark:divide-white/10">
              {courses.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-4 px-6 py-3">
                  <div>
                    <Link href={`/dashboard/courses/${c.slug}`} className="text-sm font-medium text-foreground hover:text-qcm-blue">
                      <T>{c.title}</T>
                    </Link>
                    <p className="text-xs text-qcm-muted dark:text-foreground/60">
                      <T>{c.category}</T> <T>· enrolled </T><T>{fmt(c.enrolledAt)}</T>
                    </p>
                  </div>
                  <Link href={`/dashboard/courses/${c.slug}`} className="text-xs font-medium text-qcm-blue"><T>Open</T></Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </DashboardShell>
  );
}
