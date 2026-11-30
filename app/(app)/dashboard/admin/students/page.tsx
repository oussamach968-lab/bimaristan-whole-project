import { loadErrorHint } from "@/lib/admin-money-format";
import type { Metadata } from "next";
import Link from "next/link";
import { Search, Wallet as WalletIcon } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/supabase/auth";
import { searchStudents } from "@/lib/admin-students";
import { dateOnly, dzd } from "@/lib/admin-money-format";

export const metadata: Metadata = { title: "Students — Bimaristan Admin" };

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  await requireRole(["super_admin", "admin"]);
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim().slice(0, 80) ?? "";
  const res = await searchStudents(q);

  return (
    <DashboardShell title="Students">
      <h2 className="text-2xl font-semibold text-foreground">Find a student</h2>
      <p className="mt-1 text-qcm-muted dark:text-foreground/70">
        Search by name, email or phone number. Open a student to see their subscriptions and wallet.
      </p>

      <form action="/dashboard/admin/students" className="mt-5 flex max-w-2xl gap-2" role="search">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-qcm-muted" aria-hidden />
          <input
            name="q"
            defaultValue={q}
            placeholder="Name, email or phone…"
            aria-label="Search students"
            className="h-11 w-full rounded-lg border border-qcm-line bg-card pl-9 pr-3 text-base text-foreground dark:border-white/15"
          />
        </div>
        <button type="submit" className="h-11 shrink-0 rounded-lg bg-qcm-blue px-5 text-sm font-semibold text-white hover:bg-qcm-blue/90">
          Search
        </button>
      </form>

      {!res.ok ? (
        <p className="mt-6 text-sm font-medium text-destructive" role="alert">
          Could not load students. Please try again.
          <span className="mt-1 block font-normal text-qcm-muted dark:text-foreground/60" data-testid="load-error">{loadErrorHint(res.error)}</span>
        </p>
      ) : res.rows.length === 0 ? (
        <p className="mt-6 text-sm text-qcm-muted dark:text-foreground/60" data-testid="students-empty">
          No student matches “{q}”.
        </p>
      ) : (
        <>
          <p className="mt-6 text-sm text-qcm-muted dark:text-foreground/60">
            {q ? `${res.rows.length} result${res.rows.length === 1 ? "" : "s"}` : "Newest accounts"}
            {res.rows.length === 25 ? " (showing the first 25 — type more to narrow it down)" : ""}
          </p>
          <ul className="mt-3 divide-y divide-qcm-line overflow-hidden rounded-xl border border-qcm-line bg-card dark:divide-white/10 dark:border-white/10" data-testid="students-list">
            {res.rows.map((s) => (
              <li key={s.id}>
                <Link
                  prefetch={false}
                  href={`/dashboard/admin/students/${s.id}`}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">
                      {s.fullName || "—"}
                      {s.role !== "student" && (
                        <span className="ml-2 rounded-full bg-black/5 px-2 py-0.5 text-xs font-medium capitalize dark:bg-white/10">{s.role}</span>
                      )}
                    </p>
                    <p className="truncate text-sm text-qcm-muted dark:text-foreground/60">
                      {s.email || "no email"}
                      {s.phone ? ` · ${s.phone}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4 text-sm">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        s.activeSubs > 0 ? "bg-qcm-teal/10 text-qcm-teal" : "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-foreground/60"
                      }`}
                    >
                      {s.activeSubs > 0 ? `${s.activeSubs} active subscription${s.activeSubs === 1 ? "" : "s"}` : "No active subscription"}
                    </span>
                    <span className="flex items-center gap-1.5 text-foreground">
                      <WalletIcon className="size-4 text-qcm-muted" aria-hidden />
                      {dzd(s.walletBalance)}
                    </span>
                    <span className="hidden text-qcm-muted sm:inline dark:text-foreground/60">Joined {dateOnly(s.createdAt)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </DashboardShell>
  );
}
