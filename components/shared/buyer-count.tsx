"use client";

import { Users } from "lucide-react";

import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/lang-provider";

const TEXT = {
  bought: ["1 student already bought this", "{n} students already bought this"],
  enrolled: ["1 student already enrolled", "{n} students already enrolled"],
  subscribed: ["1 student already subscribed", "{n} students already subscribed"],
} as const;

/** "1,234 students already bought this" — hidden while nobody has. */
export function BuyerCount({ count, kind = "bought", className }: { count: number; kind?: keyof typeof TEXT; className?: string }) {
  const t = useT();
  if (!count || count < 1) return null;
  const [one, many] = TEXT[kind];
  return (
    <p className={cn("flex items-center gap-2 text-sm font-medium", className)} data-testid="buyer-count" data-count={count}>
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
        <Users className="size-4" aria-hidden />
      </span>
      <span>{count === 1 ? t(one) : t(many, { n: count.toLocaleString("en-US") })}</span>
    </p>
  );
}
