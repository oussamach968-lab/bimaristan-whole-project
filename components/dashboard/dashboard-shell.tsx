"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, Search, X } from "lucide-react";

import { Sidebar } from "@/components/dashboard/sidebar";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { UiLangSwitch } from "@/components/i18n/ui-lang-switch";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { InstallBanner } from "@/components/pwa/install-banner";
import { EASE } from "@/components/shared/motion";

import { T, useT } from "@/components/i18n/lang-provider";
/**
 * App shell shared by /dashboard and /wallet (frames 46:14 / 50:243 topbar +
 * 40:15 / 50:268 sidebar). Sidebar is fixed on lg+, a slide-in drawer below.
 */
export function DashboardShell({
  title,
  subtitle,
  children,
  compact = false,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  compact?: boolean;
}) {
  const tUi = useT();
  const [open, setOpen] = useState(false);
  const router = useRouter();

  function submitSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get("q") ?? "").trim().slice(0, 100);
    router.push(q ? `/dashboard/explore?q=${encodeURIComponent(q)}` : "/dashboard/explore");
  }

  return (
    <div className="min-h-dvh bg-surface dark:bg-background">
      {/* Fixed sidebar (desktop) */}
      <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">
        <Sidebar compact={compact} className="hairline border-r" />
      </div>

      {/* Mobile drawer */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-40 bg-black/40 lg:hidden"
              aria-hidden
            />
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.3, ease: EASE }}
              className="fixed inset-y-0 left-0 z-50 lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label={tUi("Navigation")}
            >
              <Sidebar onNavigate={() => setOpen(false)} />
              <button
                type="button"
                aria-label={tUi("Close menu")}
                onClick={() => setOpen(false)}
                className="absolute right-3 top-4 inline-flex size-9 items-center justify-center rounded-card text-ink hover:bg-black/5 dark:text-foreground"
              >
                <X className="size-5" />
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main column */}
      <div className={compact ? "lg:pl-20" : "lg:pl-[261px]"}>
        {/* Topbar — 55px, hairline bottom border, title + search */}
        <header className="hairline sticky top-0 z-20 flex h-[55px] items-center gap-3 border-b bg-card/95 px-4 backdrop-blur-sm sm:px-6 lg:px-[34px] dark:bg-card/95">
          <button
            type="button"
            aria-label={tUi("Open menu")}
            onClick={() => setOpen(true)}
            className="inline-flex size-9 items-center justify-center rounded-card text-ink hover:bg-black/5 dark:text-foreground lg:hidden"
          >
            <Menu className="size-5" />
          </button>

          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="truncate text-lg font-semibold text-ink dark:text-foreground sm:text-xl">
              <T>{title}</T>
            </h1>
            {subtitle && (
              <span className="hidden truncate text-sm text-ink/80 dark:text-foreground/70 sm:inline">
                <T>{subtitle}</T>
              </span>
            )}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <form role="search" onSubmit={submitSearch} className="relative hidden sm:block">
              <label>
              <span className="sr-only"><T>Search courses, packs</T></span>
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink/50 dark:text-foreground/50"
                aria-hidden
              />
              <input
                type="search"
                name="q"
                maxLength={100}
                placeholder={tUi("Search courses , Packs ...")}
                className="hairline h-6 w-[227px] rounded-[30px] border bg-sidebar pl-8 pr-3 text-xs font-light text-ink placeholder:text-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-background dark:text-foreground dark:placeholder:text-foreground/50"
              />
              </label>
            </form>
            {!compact && <NotificationBell />}
            <UiLangSwitch />
            <ThemeToggle />
          </div>
        </header>

        <main className="px-4 py-7 sm:px-6 lg:px-[57px] lg:py-10">
          {!compact && <InstallBanner />}
          {children}
        </main>
      </div>
    </div>
  );
}
