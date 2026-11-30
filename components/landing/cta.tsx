"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/shared/motion";

import { T } from "@/components/i18n/lang-provider";
/**
 * Figma nodes 31:524–31:528 — full-bleed #00174B band, SemiBold 48
 * headline, Regular 24 subline, centered blue 307×48 button (7px radius).
 */
export function Cta() {
  return (
    <section className="hairline border-t bg-navy">
      <div className="mx-auto flex min-h-[360px] max-w-[1440px] flex-col justify-center px-5 py-16 sm:px-10 lg:min-h-[458px] lg:px-20">
        <Reveal as="h2" className="max-w-[1109px] text-[30px] font-semibold leading-tight text-navy-foreground sm:text-[40px] lg:text-cta">
          <T>Ready to Advance Your Medical Knowledge ?</T>
        </Reveal>
        <Reveal
          as="p"
          index={1}
          className="mt-6 max-w-[1022px] text-lg text-navy-foreground sm:text-body-lg"
        >
          <T>Join thousands of medical professionals using Bimaristan to stay
          ahead of the curve.</T>
        </Reveal>
        <Reveal index={2} className="mt-10 flex justify-center">
          <Button variant="plan" className="h-12 w-full max-w-[307px] font-semibold text-base" asChild>
            <Link href="/login"><T>Start your journey now</T></Link>
          </Button>
        </Reveal>
      </div>
    </section>
  );
}
