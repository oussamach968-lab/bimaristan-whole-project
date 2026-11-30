"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EASE, Reveal } from "@/components/shared/motion";
import { cn } from "@/lib/utils";
import { plans, type Plan } from "@/lib/data";

import { T } from "@/components/i18n/lang-provider";
/**
 * Figma nodes 31:445–31:501 — three pricing variants:
 *   basic:    white card, ✓ for included / ✕ for excluded, outline button
 *   featured: #E5EEFF "Plus plan", physically larger & elevated, blue button
 *   premium:  #00174B card, white text, blue button
 * All: 1px rgba(0,0,0,.5) border, 10px radius; buttons 7px radius, 48px tall.
 */
export type LivePrice = { min: number; max: number };
const fmt = (n: number) => `${Math.round(n).toLocaleString("fr-DZ").replace(/\u202f|\u00a0/g, " ")} DA`;

function PricingCard({ plan, index, live }: { plan: Plan; index: number; live?: LivePrice }) {
  const reduce = useReducedMotion();
  const isFeatured = plan.variant === "featured";
  const isPremium = plan.variant === "premium";

  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.6, ease: EASE, delay: index * 0.1 }}
      whileHover={reduce ? undefined : { y: -6 }}
      className={cn(
        "flex w-full max-w-[386px] flex-col rounded-card border p-6 sm:p-7",
        isFeatured
          ? "border-black/50 bg-tint lg:min-h-[451px] lg:-translate-y-[12px] lg:scale-[1.0] dark:border-white/30"
          : "border-black/50 lg:min-h-[405px] dark:border-white/30",
        plan.variant === "basic" && "bg-card",
        isPremium && "bg-navy text-navy-foreground"
      )}
    >
      {plan.recommended && (
        <span className="mb-3 inline-flex w-fit items-center rounded-full bg-primary px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
          <T>★ Recommended</T>
        </span>
      )}
      <h3
        className={cn(
          "font-medium",
          isFeatured ? "text-[26px] sm:text-price" : "text-xl",
          isPremium ? "text-navy-foreground" : "text-foreground"
        )}
      >
        <T>{plan.name}</T>
      </h3>

      <p className="mt-2 flex items-baseline gap-2">
        <span
          className={cn(
            "text-price font-semibold",
            isPremium ? "text-navy-foreground" : "text-foreground"
          )}
        >
          {live ? (
            <span data-testid={`price-${plan.id}`}>
              {live.min !== live.max && <span className="mr-1 text-base font-medium"><T>From</T></span>}
              {fmt(live.min)}
            </span>
          ) : (
            <T>{plan.price}</T>
          )}
        </span>
        <span
          className={cn(
            "text-[15px]",
            isPremium ? "text-navy-foreground" : "text-foreground"
          )}
        >
          <T>{plan.period}</T>
        </span>
      </p>

      <ul className="mt-8 space-y-[11px]">
        {plan.features.map((feature) => (
          <li key={feature.label} className="flex items-start gap-3">
            {feature.included ? (
              <CheckCircle2
                className={cn(
                  "mt-px size-6 shrink-0",
                  isPremium ? "text-navy-foreground" : "text-primary"
                )}
                strokeWidth={1.75}
                aria-hidden
              />
            ) : (
              <XCircle
                className="mt-px size-6 shrink-0 text-foreground/60"
                strokeWidth={1.75}
                aria-hidden
              />
            )}
            <span
              className={cn(
                "text-sm leading-6",
                isPremium ? "text-navy-foreground" : "text-foreground",
                !feature.included && "text-foreground/60"
              )}
            >
              <T>{feature.label}</T>
              {!feature.included && <span className="sr-only"> <T>(not included)</T></span>}
            </span>
          </li>
        ))}
      </ul>

      <Button
        asChild
        variant={plan.variant === "basic" ? "planGhost" : "plan"}
        className="mx-auto mt-auto h-12 w-full max-w-[307px]"
      >
        <Link href="/dashboard/subscribe" data-testid={`plan-cta-${plan.id}`}><T>{plan.cta}</T></Link>
      </Button>
    </motion.article>
  );
}

export function Pricing({ prices }: { prices?: Partial<Record<string, LivePrice>> }) {
  return (
    <section id="pricing" className="hairline border-t">
      <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-10 lg:px-20 lg:py-[88px]">
        <Reveal as="h2" className="text-center text-[28px] font-semibold text-ink dark:text-foreground sm:text-section">
          <T>Simple , Transparent Pricing</T>
        </Reveal>
        <Reveal
          as="p"
          index={1}
          className="mx-auto mt-3 max-w-[517px] text-center text-lg font-medium text-ink dark:text-foreground sm:text-body-lg"
        >
          <T>Choose the plan that fits your study needs</T>
        </Reveal>

        {/* Featured "Plus" card sits in the middle, slightly larger/raised */}
        <div className="mt-12 flex flex-col items-center gap-6 lg:mt-[100px] lg:flex-row lg:items-end lg:justify-center lg:gap-8">
          {plans.map((plan, i) => (
            <PricingCard key={plan.id} plan={plan} index={i} live={prices?.[plan.id]} />
          ))}
        </div>
      </div>
    </section>
  );
}
