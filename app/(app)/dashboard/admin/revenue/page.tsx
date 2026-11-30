import { loadErrorHint } from "@/lib/admin-money-format";
import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { filtersToQuery, getRevenueSummary, getSubscriptionRows, parseFilters } from "@/lib/admin-revenue";
import { dateOnly, dzd, durationLabel, methodLabel, STATUS_LABEL } from "@/lib/admin-money-format";

export const metadata: Metadata = { title: "Revenue — Bimaristan Admin" };

const PAGE_SIZE = 50;
const input = "mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground dark:border-white/15";
const lbl = "block text-xs font-medium text-qcm-muted dark:text-foreground/60";

function chip(status: string): string {
  if (status === "active") return "bg-qcm-teal/10 text-qcm-teal";
  if (status === "canceled") return "bg-red-500/10 text-destructive";
  return "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-foreground/60";
}

export default async function AdminRevenuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(["super_admin", "admin"]);
  const sp = await searchParams;
  const f = parseFilters(sp);

  const [summary, rows] = await Promise.all([
    getRevenueSummary(f.from, f.to),
    getSubscriptionRows(f, PAGE_SIZE, (f.page - 1) * PAGE_SIZE),
  ]);

  if (!summary.ok || !rows.ok) {
    return (
      <DashboardShell title="Revenue">
        <p className="text-sm font-medium text-destructive" role="alert">
          Could not load the revenue report. Please try again.
          <span className="mt-1 block font-normal text-qcm-muted dark:text-foreground/60" data-testid="load-error">
            {loadErrorHint(!summary.ok ? summary.error : !rows.ok ? rows.error : "")}
          </span>
        </p>
      </DashboardShell>
    );
  }

  const t = summary.rows.reduce(
    (a, r) => ({
      students: a.students + r.activeStudents,
      subs: a.subs + r.activeSubs,
      ending: a.ending + r.expiring30d,
      gross: a.gross + r.gross,
      refunded: a.refunded + r.refunded,
      net: a.net + r.net,
      wallet: a.wallet + r.walletAmount,
      card: a.card + r.cardAmount,
      walletN: a.walletN + r.walletCount,
      cardN: a.cardN + r.cardCount,
      manual: a.manual + r.manualAmount,
      manualN: a.manualN + r.manualCount,
    }),
    { students: 0, subs: 0, ending: 0, gross: 0, refunded: 0, net: 0, wallet: 0, card: 0, walletN: 0, cardN: 0, manual: 0, manualN: 0 }
  );
  const paid = t.wallet + t.card + t.manual;
  const pct = (v: number) => (paid > 0 ? Math.round((v / paid) * 100) : 0);

  const hrefFor = (over: Partial<typeof f>) => `/dashboard/admin/revenue?${filtersToQuery({ ...f, page: undefined, ...over })}`;
  const exportHref = (kind: string, sep?: string) =>
    `/dashboard/admin/revenue/export?${filtersToQuery({ ...f, page: undefined }, { kind, ...(sep ? { sep } : {}) })}`;

  const pages = Math.max(1, Math.ceil(rows.total / PAGE_SIZE));
  const firstRow = rows.total === 0 ? 0 : (f.page - 1) * PAGE_SIZE + 1;
  const lastRow = (f.page - 1) * PAGE_SIZE + rows.rows.length;
  const pageHref = (p: number) => `/dashboard/admin/revenue?${filtersToQuery({ ...f, page: p })}`;
  const selectedUni = summary.rows.find((r) => r.universityKey === f.university);

  return (
    <DashboardShell title="Revenue">
      <h2 className="text-2xl font-semibold text-foreground">Revenue by university</h2>
      <p className="mt-1 max-w-3xl text-qcm-muted dark:text-foreground/70">
        “Active” numbers are as of today. Money numbers count subscriptions that <strong>started</strong> inside the dates you pick
        (all time if you leave them empty). Free subscriptions and book codes are counted but bring in 0 DZD.
      </p>

      {/* ---------- filters ---------- */}
      <form action="/dashboard/admin/revenue" className="mt-5 grid gap-3 rounded-xl border border-qcm-line bg-card p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-white/10" data-testid="revenue-filters">
        <div>
          <label className={lbl} htmlFor="f-from">Started from</label>
          <input id="f-from" type="date" name="from" defaultValue={f.from ?? ""} className={input} />
        </div>
        <div>
          <label className={lbl} htmlFor="f-to">Started until</label>
          <input id="f-to" type="date" name="to" defaultValue={f.to ?? ""} className={input} />
        </div>
        <div>
          <label className={lbl} htmlFor="f-uni">University</label>
          <select id="f-uni" name="university" defaultValue={f.university ?? ""} className={input}>
            <option value="">All universities</option>
            {summary.rows.map((r) => (
              <option key={r.universityKey} value={r.universityKey}>{r.universityName}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lbl} htmlFor="f-status">Status</label>
          <select id="f-status" name="status" defaultValue={f.status ?? ""} className={input}>
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="canceled">Canceled</option>
          </select>
        </div>
        <div>
          <label className={lbl} htmlFor="f-method">Paid with</label>
          <select id="f-method" name="method" defaultValue={f.method ?? ""} className={input}>
            <option value="">Any</option>
            <option value="wallet">Wallet</option>
            <option value="card">Card</option>
            <option value="baridimob_ccp">BaridiMob / CCP</option>
            <option value="book_token">Book code</option>
            <option value="free">Free (grant)</option>
          </select>
        </div>
        <div>
          <label className={lbl} htmlFor="f-end">Ending within</label>
          <select id="f-end" name="ending" defaultValue={f.endingDays ? String(f.endingDays) : ""} className={input}>
            <option value="">Any time</option>
            {[7, 14, 30, 60, 90].map((d) => (
              <option key={d} value={d}>{d} days</option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-6">
          <button type="submit" className="h-10 rounded-lg bg-qcm-blue px-5 text-sm font-semibold text-white hover:bg-qcm-blue/90">Apply</button>
          <Link href="/dashboard/admin/revenue" className="inline-flex h-10 items-center rounded-lg border border-qcm-line px-4 text-sm font-semibold text-foreground hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10">Reset</Link>
        </div>
      </form>

      {/* ---------- headline numbers ---------- */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="revenue-cards">
        {[
          { k: "Active students", v: t.students.toLocaleString("en-US"), n: `${t.subs.toLocaleString("en-US")} active subscriptions` },
          { k: "Ending in 30 days", v: t.ending.toLocaleString("en-US"), n: "active subscriptions about to end" },
          { k: "Net revenue", v: dzd(t.net), n: `${dzd(t.gross)} paid − ${dzd(t.refunded)} refunded` },
          { k: "Wallet / card / BaridiMob-CCP", v: `${pct(t.wallet)}% / ${pct(t.card)}% / ${pct(t.manual)}%`, n: `Wallet ${dzd(t.wallet)} (${t.walletN}) · Card ${dzd(t.card)} (${t.cardN}) · BaridiMob / CCP ${dzd(t.manual)} (${t.manualN})` },
        ].map((c) => (
          <div key={c.k} className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10">
            <p className="text-sm text-qcm-muted dark:text-foreground/60">{c.k}</p>
            <p className="mt-1 text-2xl font-semibold text-foreground">{c.v}</p>
            <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">{c.n}</p>
          </div>
        ))}
      </div>

      {/* ---------- per university ---------- */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-foreground">By university</h3>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <a href={exportHref("summary")} className="inline-flex items-center gap-1.5 font-semibold text-qcm-blue hover:underline" data-testid="export-summary">
            <Download className="size-4" aria-hidden /> Download this table (CSV)
          </a>
          <a href={exportHref("summary", "comma")} className="text-qcm-muted hover:underline dark:text-foreground/60" data-testid="export-summary-comma">comma version</a>
        </div>
      </div>
      <div className="mt-3 overflow-x-auto rounded-xl border border-qcm-line bg-card dark:border-white/10">
        <table className="w-full min-w-[900px] text-left text-sm" data-testid="revenue-table">
          <thead className="bg-surface text-qcm-muted dark:bg-background dark:text-foreground/60">
            <tr>
              <th className="px-3 py-3 font-medium">University</th>
              <th className="px-3 py-3 text-right font-medium">Active students</th>
              <th className="px-3 py-3 text-right font-medium">Net</th>
              <th className="px-3 py-3 text-right font-medium">Wallet</th>
              <th className="px-3 py-3 text-right font-medium">Card</th>
              <th className="px-3 py-3 text-right font-medium">BaridiMob / CCP</th>
              <th className="px-3 py-3 text-right font-medium">Gross</th>
              <th className="px-3 py-3 text-right font-medium">Refunded</th>
              <th className="px-3 py-3 text-right font-medium">Free</th>
              <th className="px-3 py-3 font-medium">Active plans (1 mo · 6 mo · 1 yr)</th>
              <th className="px-3 py-3 font-medium">Ends (next → last)</th>
              <th className="px-3 py-3 text-right font-medium">Ending ≤30d</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-qcm-line dark:divide-white/10">
            {summary.rows.length === 0 && (
              <tr><td colSpan={12} className="px-3 py-6 text-center text-qcm-muted">No subscriptions yet.</td></tr>
            )}
            {summary.rows.map((r) => (
              <tr key={r.universityKey} data-testid="uni-row" data-uni={r.universityName}>
                <td className="px-3 py-3 font-semibold text-foreground">
                  <Link prefetch={false} href={hrefFor({ university: r.universityKey })} className="hover:underline">{r.universityName}</Link>
                </td>
                <td className="px-3 py-3 text-right" data-col="students">{r.activeStudents}</td>
                <td className="px-3 py-3 text-right font-semibold whitespace-nowrap text-foreground" data-col="net">{dzd(r.net)}</td>
                <td className="px-3 py-3 text-right whitespace-nowrap" data-col="wallet">{dzd(r.walletAmount)} <span className="text-qcm-muted">({r.walletCount})</span></td>
                <td className="px-3 py-3 text-right whitespace-nowrap" data-col="card">{dzd(r.cardAmount)} <span className="text-qcm-muted">({r.cardCount})</span></td>
                <td className="px-3 py-3 text-right whitespace-nowrap" data-col="manual">{dzd(r.manualAmount)} <span className="text-qcm-muted">({r.manualCount})</span></td>
                <td className="px-3 py-3 text-right whitespace-nowrap" data-col="gross">{dzd(r.gross)}</td>
                <td className="px-3 py-3 text-right whitespace-nowrap" data-col="refunded">{dzd(r.refunded)}</td>
                <td className="px-3 py-3 text-right" data-col="free">{r.freeCount}</td>
                <td className="px-3 py-3 whitespace-nowrap" data-col="plans">
                  {r.active1month} · {r.active6months} · {r.active1year}{r.activeOther ? ` · +${r.activeOther} other` : ""}
                </td>
                <td className="px-3 py-3 whitespace-nowrap" data-col="ends">
                  {r.nextExpiry ? `${dateOnly(r.nextExpiry)} → ${dateOnly(r.lastExpiry)}` : "—"}
                </td>
                <td className="px-3 py-3 text-right" data-col="ending">{r.expiring30d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ---------- subscriptions list ---------- */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-foreground">
          Subscriptions{selectedUni ? ` — ${selectedUni.universityName}` : ""} <span className="text-base font-normal text-qcm-muted">({rows.total.toLocaleString("en-US")})</span>
        </h3>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <a href={exportHref("subscriptions")} className="inline-flex items-center gap-1.5 font-semibold text-qcm-blue hover:underline" data-testid="export-subs">
            <Download className="size-4" aria-hidden /> Download this list (CSV)
          </a>
          <a href={exportHref("subscriptions", "comma")} className="text-qcm-muted hover:underline dark:text-foreground/60" data-testid="export-subs-comma">comma version</a>
        </div>
      </div>
      <p className="mt-1 text-xs text-qcm-muted dark:text-foreground/60">The download contains every row that matches your filters, not only this page.</p>

      <div className="mt-3 overflow-x-auto rounded-xl border border-qcm-line bg-card dark:border-white/10">
        <table className="w-full min-w-[980px] text-left text-sm" data-testid="subs-table">
          <thead className="bg-surface text-qcm-muted dark:bg-background dark:text-foreground/60">
            <tr>
              <th className="px-4 py-3 font-medium">Student</th>
              <th className="px-4 py-3 font-medium">University · year</th>
              <th className="px-4 py-3 font-medium">Length</th>
              <th className="px-4 py-3 font-medium">Paid with</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Started</th>
              <th className="px-4 py-3 font-medium">Ends</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-qcm-line dark:divide-white/10">
            {rows.rows.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-6 text-center text-qcm-muted" data-testid="subs-empty">Nothing matches these filters.</td></tr>
            )}
            {rows.rows.map((r) => (
              <tr key={r.subId} data-testid="sub-row">
                <td className="px-4 py-3">
                  <Link prefetch={false} href={`/dashboard/admin/students/${r.userId}`} className="font-semibold text-foreground hover:underline">{r.fullName || "—"}</Link>
                  <p className="text-xs text-qcm-muted dark:text-foreground/60">{r.email}</p>
                </td>
                <td className="px-4 py-3">{r.universityName} · {r.yearLabel ?? "—"}</td>
                <td className="px-4 py-3 whitespace-nowrap">{durationLabel(r.duration)}</td>
                <td className="px-4 py-3 whitespace-nowrap" data-col="method">{methodLabel(r.method)}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {dzd(r.amount)}
                  {r.refunded > 0 && <span className="block text-xs text-qcm-muted">refunded {dzd(r.refunded)}</span>}
                </td>
                <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${chip(r.status)}`}>{STATUS_LABEL[r.status] ?? r.status}</span></td>
                <td className="px-4 py-3 whitespace-nowrap">{dateOnly(r.startsAt)}</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {dateOnly(r.expiresAt)}
                  {r.daysLeft !== null && <span className="block text-xs text-qcm-muted">{r.daysLeft} day{r.daysLeft === 1 ? "" : "s"} left</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.total > PAGE_SIZE && (
        <nav className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Pages">
          <p className="text-qcm-muted dark:text-foreground/60">
            Showing {firstRow}–{lastRow} of {rows.total.toLocaleString("en-US")}
          </p>
          <div className="flex gap-2">
            {f.page > 1 ? (
              <Link prefetch={false} href={pageHref(f.page - 1)} className="rounded-lg border border-qcm-line px-4 py-2 font-semibold hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10">Previous</Link>
            ) : null}
            {f.page < pages ? (
              <Link prefetch={false} href={pageHref(f.page + 1)} className="rounded-lg border border-qcm-line px-4 py-2 font-semibold hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10" data-testid="next-page">Next</Link>
            ) : null}
          </div>
        </nav>
      )}
    </DashboardShell>
  );
}
