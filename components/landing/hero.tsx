"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EASE } from "@/components/shared/motion";
import { HeroArt } from "@/components/shared/medical-art";

import { T } from "@/components/i18n/lang-provider";
const item = {
  hidden: { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.65, ease: EASE } },
};

/**
 * Figma nodes 31:352–31:363 — hero with badge, 70px headline, two CTAs,
 * 519×474 image and two floating shadow-card stats ("+ 25 Courses",
 * "+2000 Students that are satisfied").
 */
export function Hero() {
  const reduce = useReducedMotion();

  return (
    <section className="mx-auto max-w-[1440px] px-5 pb-16 pt-12 sm:px-10 lg:px-20 lg:pb-24 lg:pt-[78px]">
      <motion.div
        className="grid items-start gap-12 lg:grid-cols-[minmax(0,796fr)_minmax(0,519fr)] lg:gap-16"
        variants={reduce ? undefined : { visible: { transition: { staggerChildren: 0.1 } } }}
        initial={reduce ? false : "hidden"}
        animate="visible"
      >
        {/* Copy column */}
        <div>
          <motion.div variants={item}>
            <Badge variant="hero"><T>Medical Education Platform</T></Badge>
          </motion.div>

          <motion.h1
            variants={item}
            className="mt-5 max-w-[796px] text-[40px] font-semibold leading-[1.15] text-ink dark:text-foreground sm:text-[56px] lg:text-display"
          >
            <T>Master your medical Career with Bimaristan</T>
          </motion.h1>

          <motion.div
            variants={item}
            className="mt-10 flex flex-col gap-4 sm:flex-row sm:gap-7 lg:mt-[72px]"
          >
            <Button variant="primary" size="lg" className="w-full text-xl sm:w-[269px] lg:text-2xl" asChild>
              <Link href="#courses"><T>Explore Courses</T></Link>
            </Button>
            <Button variant="outline" size="lg" className="w-full text-xl sm:w-[269px] lg:text-2xl" asChild>
              <Link href="/business" data-testid="hero-b2b">B2B</Link>
            </Button>
          </motion.div>
        </div>

        {/* Image column with floating stat cards */}
        <motion.div variants={item} className="relative mx-auto w-full max-w-[519px]">
          <div className="relative aspect-[519/474] w-full overflow-hidden rounded-card">
            <HeroArt className="absolute inset-0 size-full" />
          </div>

          {/* "+ 25 Courses" — sits above the image's top-right corner */}
          <motion.div
            initial={reduce ? false : { opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE, delay: 0.5 }}
            className="absolute -top-6 right-2 flex h-[55px] w-[200px] items-center justify-center rounded-card bg-card shadow-card sm:-top-[42px] sm:right-[18px] sm:w-[243px]"
          >
            <p className="text-xl font-medium text-card-foreground sm:text-2xl">
              <T>+ 25 Courses</T>
            </p>
          </motion.div>

          {/* "+2000 Students" — overlaps the image's bottom-left edge */}
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE, delay: 0.65 }}
            className="absolute -bottom-8 -left-2 flex h-[96px] w-[210px] items-center justify-center rounded-card bg-card px-4 shadow-card sm:-bottom-[68px] sm:-left-[100px] sm:h-[110px] sm:w-[243px]"
          >
            <p className="text-center text-xl font-medium leading-snug text-card-foreground sm:text-2xl">
              <T>+2000 Students that are satisfied</T>
            </p>
          </motion.div>
        </motion.div>
      </motion.div>
    </section>
  );
}
