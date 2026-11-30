"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { PlayCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { EASE } from "@/components/shared/motion";
import type { Course } from "@/lib/data";

import { T } from "@/components/i18n/lang-provider";
/**
 * Figma nodes 31:396… — 360×449 white card, shadow 0 0 4px .25,
 * 176px image, #E5EEFF year pill, SemiBold 18 title, Regular 14 body,
 * SemiBold 18 price + blue "Preview" with play icon, 7px #2563EB
 * bottom accent bar.
 */
export function CourseCard({ course, index }: { course: Course; index: number }) {
  const reduce = useReducedMotion();

  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.55, ease: EASE, delay: index * 0.08 }}
      whileHover={reduce ? undefined : { y: -6 }}
      className="flex h-[449px] w-[300px] shrink-0 snap-start flex-col overflow-hidden rounded-card bg-card shadow-card sm:w-[360px]"
    >
      {/* Image — 176px */}
      <div className="relative h-[176px] w-full shrink-0 bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={course.image}
          alt={course.imageAlt}
          className="absolute inset-0 size-full object-cover"
        />
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col px-4 pb-4 pt-[21px]">
        <Badge variant="year" className="w-fit">
          <T>{course.year}</T>
        </Badge>

        <h3 className="mt-2.5 text-lg font-semibold text-card-foreground">
          <T>{course.title}</T>
        </h3>

        <p className="mt-2 max-w-[315px] text-sm text-card-foreground">
          <T>{course.description}</T>
        </p>

        <div className="mt-auto flex items-end justify-between">
          <p className="text-lg font-semibold text-card-foreground">
            <T>{course.price}</T>
          </p>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <T>Preview</T>
            <PlayCircle className="size-6" strokeWidth={1.75} aria-hidden />
          </Link>
        </div>
      </div>

      {/* 7px blue accent bar */}
      <div className="h-[7px] w-full shrink-0 bg-primary" aria-hidden />
    </motion.article>
  );
}
