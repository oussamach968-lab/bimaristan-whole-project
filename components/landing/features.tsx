"use client";

import {
  FileQuestion,
  GraduationCap,
  WalletCards,
} from "lucide-react";

import { Reveal } from "@/components/shared/motion";

import { T } from "@/components/i18n/lang-provider";
/**
 * Figma nodes 31:364–31:388 — "Why choose Bimaristan ?" bento:
 *   - #E5EEFF large card "Top class students" (school icon)
 *   - #00174B "QcM Bank" (quiz icon, white copy)
 *   - white "Flashcards" (cards_star icon)
 * All cards: 0.3px black border, 10px radius. Icons rebuilt with Lucide
 * to keep them crisp and themeable.
 */
export function Features() {
  return (
    <section id="features" className="hairline border-t">
      <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-10 lg:px-20 lg:py-[88px]">
        <Reveal as="h2" className="text-center text-[28px] font-semibold text-ink dark:text-foreground sm:text-section">
          <T>Why choose Bimaristan ?</T>
        </Reveal>
        <Reveal
          as="p"
          index={1}
          className="mx-auto mt-3 max-w-[612px] text-center text-lg font-medium text-ink dark:text-foreground sm:text-body-lg"
        >
          <T>All what you need to excel in your medical journey</T>
        </Reveal>

        {/* Bento — 739 / 519 split on a 1280 grid ≈ 7:5 columns */}
        <div className="mt-12 grid gap-5 lg:mt-[72px] lg:grid-cols-12 lg:gap-6">
          {/* Top class students */}
          <Reveal className="hairline rounded-card border bg-tint p-8 sm:p-10 lg:col-span-7 lg:row-span-2 lg:p-12">
            <GraduationCap
              className="size-14 text-primary sm:size-[71px]"
              strokeWidth={1.5}
              aria-hidden
            />
            <h3 className="mt-16 text-[26px] font-semibold text-tint-foreground sm:mt-24 sm:text-feature lg:mt-[120px]">
              <T>Top class students</T>
            </h3>
            <p className="mt-7 max-w-[691px] text-lg font-medium leading-relaxed text-tint-foreground sm:text-body-lg">
              <T>Learn from world-renowned specialists and dedicated medical
              educators who bring real-world clinical experience into every
              lesson.</T>
            </p>
          </Reveal>

          {/* QcM Bank */}
          <Reveal
            index={1}
            className="hairline relative overflow-hidden rounded-card border bg-navy p-6 sm:p-8 lg:col-span-5 lg:min-h-[256px]"
          >
            <FileQuestion
              className="absolute right-6 top-6 size-12 text-white sm:size-[71px]"
              strokeWidth={1.5}
              aria-hidden
            />
            <h3 className="mt-10 text-[26px] font-semibold text-navy-foreground sm:mt-14 sm:text-feature">
              <T>QcM Bank</T>
            </h3>
            <p className="mt-3 max-w-[464px] pr-10 text-lg font-medium text-navy-foreground sm:text-body-lg">
              <T>Check last years questions and test yourself</T>
            </p>
          </Reveal>

          {/* Flashcards + Ai assistant */}
          <div className="grid gap-5 lg:col-span-5 lg:gap-6">
            <Reveal
              index={2}
              className="hairline rounded-card border bg-card p-5 lg:min-h-[308px]"
            >
              <WalletCards
                className="size-12 text-primary sm:size-[60px]"
                strokeWidth={1.5}
                aria-hidden
              />
              <h3 className="mt-8 text-xl font-semibold text-card-foreground">
                <T>Flashcards</T>
              </h3>
              <p className="mt-4 max-w-[221px] text-[15px] text-card-foreground">
                <T>Spaced repetition flashcards for efficient memorization.</T>
              </p>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
