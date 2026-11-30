"use client";

import { GraduationCap, Quote, Wallet } from "lucide-react";
import { FileQuestion } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

import { cn } from "@/lib/utils";
import { EASE } from "@/components/shared/motion";
import type { Stat } from "@/lib/dashboard-data";

import { T } from "@/components/i18n/lang-provider";
const icons = {
  course: GraduationCap,
  qcm: FileQuestion,
  wallet: Wallet,
} as const;

/**
 * Figma nodes 46:161 / 46:169 / 46:178 — 326×183 white stat card,
 * rgba(0,0,0,.3) border, #E5EEFF rounded icon chip, Bold 40 value, a unit
 * label and a colored note (green for deltas, blue for the wallet CTA).
 */
export function StatCard({ stat, index }: { stat: Stat; index: number }) {
  const Icon = icons[stat.icon] ?? Quote;
  const reduce = useReducedMotion();

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE, delay: index * 0.08 }}
      className="hairline flex min-h-[183px] flex-col rounded-card border bg-card p-6"
    >
      <div className="flex items-start justify-between">
        <span className="flex size-9 items-center justify-center rounded-[5px] bg-tint">
          <Icon className="size-6 text-primary" strokeWidth={1.75} aria-hidden />
        </span>
        <span
          className={cn(
            "text-xs font-medium",
            stat.noteTone === "positive" ? "text-positive" : "text-primary"
          )}
        >
          <T>{stat.note}</T>
        </span>
      </div>

      <p className="mt-5 text-[15px] text-ink dark:text-foreground">
        <T>{stat.label}</T>
      </p>

      <p className="mt-auto flex items-baseline gap-2">
        <span className="text-[40px] font-bold leading-none text-ink dark:text-foreground">
          <T>{stat.value}</T>
        </span>
        {stat.unit && (
          <span className="text-[15px] text-ink dark:text-foreground">
            <T>{stat.unit}</T>
          </span>
        )}
      </p>
    </motion.div>
  );
}
