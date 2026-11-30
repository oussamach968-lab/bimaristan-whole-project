"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ClipboardList, GraduationCap, HelpCircle, LogOut, ShieldCheck } from "lucide-react";

import { cn } from "@/lib/utils";
import { dashboardNav } from "@/lib/dashboard-data";
import { useCurrentUser } from "@/lib/use-current-user";
import { signOut } from "@/app/login/actions";
import { openFlagCount } from "@/app/(app)/dashboard/admin/flags/actions";

import { T, useT } from "@/components/i18n/lang-provider";
/** First letter of the name, for people without a picture. */
function initialOf(name: string): string {
  const ch = name.trim().charAt(0);
  return ch && name !== "Loading…" ? ch.toUpperCase() : "";
}

/**
 * Left rail. Two variants:
 *  - default (261px, #F0F4FF): logo, user profile, labelled nav, Support/Logout
 *  - compact (80px, icon-only): "B" logo, avatar, icon nav — used by the
 *    focused QCM session / results screens (frames 87:817 / 91:1645)
 */
export function Sidebar({
  onNavigate,
  className,
  compact = false,
}: {
  onNavigate?: () => void;
  className?: string;
  compact?: boolean;
}) {
  const tUi = useT();
  const pathname = usePathname();
  const me = useCurrentUser();
  const [flags, setFlags] = useState(0);
  const isStaffAdmin = me.rawRole === "admin" || me.rawRole === "super_admin";

  // Admins see how many questions students have flagged.
  useEffect(() => {
    if (!isStaffAdmin) return;
    let alive = true;
    openFlagCount()
      .then((n) => alive && setFlags(n))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isStaffAdmin, pathname]);

  const isActive = (href: string) =>
    pathname === href ||
    (href !== "/dashboard" && pathname.startsWith(href));

  if (compact) {
    return (
      <aside
        className={cn(
          "flex h-full w-20 flex-col items-center overflow-y-auto overscroll-contain bg-sidebar pb-6 pt-6 dark:bg-card",
          className
        )}
      >
        <Link
          href="/"
          aria-label={tUi("Bimaristan home")}
          className="font-extrabold text-feature text-ink dark:text-foreground"
        >
          B
        </Link>

        {me.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={me.avatarUrl} alt="" className="mt-6 size-11 rounded-full object-cover" />
        ) : (
          <span aria-hidden className="mt-6 flex size-11 items-center justify-center rounded-full bg-qcm-blue/15 text-base font-semibold text-qcm-blue">
            {initialOf(me.name)}
          </span>
        )}

        <nav aria-label={tUi("Dashboard")} className="mt-7 flex flex-col items-center gap-3">
          {dashboardNav.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex size-10 items-center justify-center rounded-card transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-ink hover:bg-primary/5 dark:text-foreground dark:hover:bg-white/5"
                )}
              >
                <Icon className="size-6" strokeWidth={1.75} aria-hidden />
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col items-center gap-3 pt-6">
          <div className="h-px w-10 bg-black/15 dark:bg-white/10" />
          <Link
            href="/dashboard/support"
            title={tUi("Support")}
            aria-label={tUi("Support")}
            className="flex size-10 items-center justify-center rounded-card text-ink hover:bg-primary/5 dark:text-foreground dark:hover:bg-white/5"
          >
            <HelpCircle className="size-6" strokeWidth={1.75} aria-hidden />
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              title={tUi("Logout")}
              aria-label={tUi("Logout")}
              className="flex size-10 items-center justify-center rounded-card text-ink hover:bg-primary/5 dark:text-foreground dark:hover:bg-white/5"
            >
              <LogOut className="size-6" strokeWidth={1.75} aria-hidden />
            </button>
          </form>
        </div>
      </aside>
    );
  }

  return (
    <aside
      className={cn(
        "flex h-full w-[261px] flex-col overflow-y-auto overscroll-contain bg-sidebar px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 dark:bg-card",
        className
      )}
    >
      <Link
        href="/"
        className="px-1 font-extrabold text-feature text-ink dark:text-foreground"
        onClick={onNavigate}
      >
        <T>Bimaristan</T>
      </Link>

      {/* User */}
      <div className="mt-8 flex items-center gap-3 px-1">
        {me.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={me.avatarUrl} alt="" className="size-11 rounded-full object-cover" />
        ) : (
          <span aria-hidden className="flex size-11 items-center justify-center rounded-full bg-qcm-blue/15 text-base font-semibold text-qcm-blue">
            {initialOf(me.name)}
          </span>
        )}
        <div className="leading-tight">
          <p className="text-[13px] font-medium text-ink dark:text-foreground">
            <T>{me.name}</T>
          </p>
          <p className="text-[13px] font-light text-ink/80 dark:text-foreground/70">
            <T>{me.role}</T>
          </p>
        </div>
      </div>

      {/* Nav */}
      <nav aria-label={tUi("Dashboard")} className="mt-7 flex flex-col gap-1">
        {dashboardNav.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-card px-2.5 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-primary/10 text-primary"
                  : "text-ink hover:bg-primary/5 dark:text-foreground dark:hover:bg-white/5"
              )}
            >
              <Icon
                className={cn(
                  "size-5 shrink-0",
                  active ? "text-primary" : "text-ink dark:text-foreground"
                )}
                strokeWidth={1.75}
                aria-hidden
              />
              <T>{item.label}</T>
            </Link>
          );
        })}

        {/* Moderator entry */}
        {(me.rawRole === "mod" ||
          me.rawRole === "super_admin" ||
          me.rawRole === "admin") && (
          <Link
            href="/dashboard/mod"
            onClick={onNavigate}
            aria-current={isActive("/dashboard/mod") ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-card px-2.5 py-2 text-sm font-medium transition-colors",
              isActive("/dashboard/mod")
                ? "bg-primary/10 text-primary"
                : "text-ink hover:bg-primary/5 dark:text-foreground dark:hover:bg-white/5"
            )}
          >
            <ClipboardList
              className={cn(
                "size-5 shrink-0",
                isActive("/dashboard/mod")
                  ? "text-primary"
                  : "text-ink dark:text-foreground"
              )}
              strokeWidth={1.75}
              aria-hidden
            />
            <T>Moderator</T>
          </Link>
        )}

        {/* Instructor entry */}
        {(me.rawRole === "instructor" ||
          me.rawRole === "super_admin" ||
          me.rawRole === "admin") && (
          <Link
            href="/dashboard/instructor"
            onClick={onNavigate}
            aria-current={isActive("/dashboard/instructor") ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-card px-2.5 py-2 text-sm font-medium transition-colors",
              isActive("/dashboard/instructor")
                ? "bg-primary/10 text-primary"
                : "text-ink hover:bg-primary/5 dark:text-foreground dark:hover:bg-white/5"
            )}
          >
            <GraduationCap
              className={cn(
                "size-5 shrink-0",
                isActive("/dashboard/instructor")
                  ? "text-primary"
                  : "text-ink dark:text-foreground"
              )}
              strokeWidth={1.75}
              aria-hidden
            />
            <T>Instructor</T>
          </Link>
        )}

        {/* Admin-only entry */}
        {(me.rawRole === "super_admin" || me.rawRole === "admin") && (
          <Link
            href="/dashboard/admin"
            onClick={onNavigate}
            aria-current={isActive("/dashboard/admin") ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-card px-2.5 py-2 text-sm font-medium transition-colors",
              isActive("/dashboard/admin")
                ? "bg-primary/10 text-primary"
                : "text-ink hover:bg-primary/5 dark:text-foreground dark:hover:bg-white/5"
            )}
          >
            <ShieldCheck
              className={cn(
                "size-5 shrink-0",
                isActive("/dashboard/admin")
                  ? "text-primary"
                  : "text-ink dark:text-foreground"
              )}
              strokeWidth={1.75}
              aria-hidden
            />
            <T>Admin</T>
            {flags > 0 ? (
              <span
                className="ml-auto rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold leading-none text-white"
                aria-label={`${flags} flagged question${flags === 1 ? "" : "s"}`}
                data-testid="sidebar-flags-badge"
              >
                {flags}
              </span>
            ) : null}
          </Link>
        )}
      </nav>

      {/* Footer pinned to bottom */}
      <div className="mt-auto pt-6">
        <div className="mb-5 h-px bg-black/15 dark:bg-white/10" />

        <div className="flex flex-col gap-1">
          <Link
            href="/dashboard/support"
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-card px-2.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-primary/5 dark:text-foreground dark:hover:bg-white/5"
          >
            <HelpCircle className="size-5" strokeWidth={1.75} aria-hidden />
            <T>Support</T>
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-card px-2.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-primary/5 dark:text-foreground dark:hover:bg-white/5"
            >
              <LogOut className="size-5" strokeWidth={1.75} aria-hidden />
              <T>Logout</T>
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
