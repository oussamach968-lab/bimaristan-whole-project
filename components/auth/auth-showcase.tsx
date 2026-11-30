"use client";

import { motion, useReducedMotion } from "framer-motion";

import { EASE } from "@/components/shared/motion";
import { ShowcaseArt } from "@/components/shared/medical-art";

import { T } from "@/components/i18n/lang-provider";
/**
 * Left half of the login screen: full-height drawn artwork (no external image), "Bimaristan" SemiBold 70 in white and
 * the Medium 24 tagline anchored to the bottom-left.
 */
export function AuthShowcase() {
  const reduce = useReducedMotion();

  return (
    <div className="relative hidden overflow-hidden lg:block">
      <ShowcaseArt className="absolute inset-0 size-full" />
      {/* Subtle bottom scrim so the white type stays readable */}
      <div
        className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent"
        aria-hidden
      />

      <motion.div
        initial={reduce ? false : { opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.15 }}
        className="absolute bottom-10 left-[38px] right-10"
      >
        <p className="text-[56px] font-semibold leading-none text-white xl:text-display">
          <T>Bimaristan</T>
        </p>
        <p className="mt-3 max-w-[612px] text-xl font-medium text-white xl:text-body-lg">
          <T>The next generation of medical education for Algerian students</T>
        </p>
      </motion.div>
    </div>
  );
}
