"use client";

import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import { PRESET_AVATARS } from "@/lib/avatars";

import { useT } from "@/components/i18n/lang-provider";
/** The ready-made avatars, one tap to choose. */
export function AvatarGrid({
  value,
  onChange,
  disabled,
}: {
  value: string | null;
  onChange: (src: string) => void;
  disabled?: boolean;
}) {
  const tUi = useT();
  return (
    <div role="radiogroup" aria-label={tUi("Choose an avatar")} className="grid grid-cols-4 gap-3 sm:grid-cols-6">
      {PRESET_AVATARS.map((a) => {
        const on = value === a.src;
        return (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={a.name}
            disabled={disabled}
            onClick={() => onChange(a.src)}
            data-testid="avatar-option"
            data-src={a.src}
            className={cn(
              "relative aspect-square overflow-hidden rounded-full ring-offset-2 ring-offset-card transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
              on ? "ring-[3px] ring-qcm-blue" : "ring-1 ring-black/10 hover:ring-qcm-blue/50 dark:ring-white/15"
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.src} alt="" className="size-full object-cover" draggable={false} />
            {on ? (
              <span className="absolute bottom-0.5 right-0.5 flex size-5 items-center justify-center rounded-full bg-qcm-blue text-white">
                <Check className="size-3" strokeWidth={3} aria-hidden />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
