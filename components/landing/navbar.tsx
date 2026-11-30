"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { UiLangSwitch } from "@/components/i18n/ui-lang-switch";
import { EASE } from "@/components/shared/motion";
import { navLinks } from "@/lib/data";

import { T, useT } from "@/components/i18n/lang-provider";
/**
 * Figma node 21:3 — 85px header, 0.23px black bottom hairline,
 * ExtraBold 36 logo, Medium 24 links, dark Signup / white Login pills.
 */
export function Navbar() {
  const tUi = useT();
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

  return (
    <motion.header
      initial={reduce ? false : { y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: EASE }}
      className="hairline sticky top-0 z-50 border-b bg-surface/90 backdrop-blur-sm dark:bg-background/90"
    >
      <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-5 sm:px-10 lg:h-[85px] lg:px-20">
        <Link
          href="/"
          className="font-extrabold text-[28px] leading-none text-ink dark:text-foreground lg:text-feature"
        >
          <T>Bimaristan</T>
        </Link>

        {/* Desktop nav — Figma: 38px gap, Medium 24 */}
        <nav
          aria-label={tUi("Main")}
          className="hidden items-center gap-[38px] lg:flex"
        >
          {navLinks.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="text-xl font-medium text-ink transition-colors hover:text-primary dark:text-foreground xl:text-2xl"
            >
              <T>{link.label}</T>
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          <UiLangSwitch />
          <ThemeToggle />
          <Button variant="dark" size="pill" asChild>
            <Link href="/login"><T>Signup</T></Link>
          </Button>
          <Button variant="ghost" size="pill" asChild>
            <Link href="/dashboard"><T>Login</T></Link>
          </Button>
        </div>

        {/* Mobile */}
        <div className="flex items-center gap-1 lg:hidden">
          <UiLangSwitch />
          <ThemeToggle />
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex size-[38px] items-center justify-center rounded-card text-ink hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-foreground dark:hover:bg-white/10"
          >
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-menu"
            aria-label={tUi("Mobile")}
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="hairline overflow-hidden border-t bg-surface dark:bg-background lg:hidden"
          >
            <div className="flex flex-col gap-1 px-5 py-4 sm:px-10">
              {navLinks.map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="rounded-card px-3 py-2.5 text-lg font-medium text-ink hover:bg-tint dark:text-foreground dark:hover:bg-tint"
                >
                  <T>{link.label}</T>
                </Link>
              ))}
              <div className="mt-3 flex gap-2.5">
                <Button variant="dark" size="sm" className="flex-1" asChild>
                  <Link href="/login"><T>Signup</T></Link>
                </Button>
                <Button variant="ghost" size="sm" className="flex-1" asChild>
                  <Link href="/login"><T>Login</T></Link>
                </Button>
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
