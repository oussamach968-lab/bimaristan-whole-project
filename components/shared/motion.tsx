"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import type { PropsWithChildren } from "react";

import { cn } from "@/lib/utils";

/** Shared easing — gentle, "medical-grade calm" rather than bouncy. */
export const EASE = [0.22, 1, 0.36, 1] as const;

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: EASE, delay: i * 0.08 },
  }),
};

type RevealProps = PropsWithChildren<{
  className?: string;
  /** stagger index */
  index?: number;
  /** render as a different tag */
  as?: "div" | "section" | "li" | "p" | "h1" | "h2";
  once?: boolean;
}>;

/**
 * Scroll-triggered reveal used across landing sections.
 * Respects prefers-reduced-motion (renders static).
 */
export function Reveal({
  children,
  className,
  index = 0,
  as = "div",
  once = true,
}: RevealProps) {
  const reduce = useReducedMotion();
  const Comp = motion[as];

  if (reduce) {
    const Tag = as;
    return <Tag className={className}>{children}</Tag>;
  }

  return (
    <Comp
      className={cn(className)}
      variants={fadeUp}
      custom={index}
      initial="hidden"
      whileInView="visible"
      viewport={{ once, amount: 0.25 }}
    >
      {children}
    </Comp>
  );
}
