"use client";

import { useState, useTransition } from "react";

import { cn } from "@/lib/utils";
import { setUiLang } from "@/lib/i18n/actions";
import { LANG_COOKIE } from "@/lib/i18n/core";
import { useLang } from "./lang-provider";

/** FR / EN switch for the whole interface (top bar, settings, sign-in pages). */
export function UiLangSwitch({ className, size = "sm" }: { className?: string; size?: "sm" | "md" }) {
  const lang = useLang();
  const [pending, start] = useTransition();
  const [shown, setShown] = useState<string | null>(null);
  const current = shown ?? lang;

  const pick = (next: "fr" | "en") => {
    if (next === current || pending) return;
    setShown(next);
    // remembered in this browser straight away (the server reads it first)...
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    start(async () => {
      // ...and saved on the account so other devices follow (a failure here doesn't block the switch)
      await setUiLang(next).catch(() => null);
      // a full reload, so every part of the page switches together
      window.location.reload();
    });
  };

  const seg = (active: boolean) =>
    cn(
      "font-bold transition-colors",
      size === "md" ? "px-4 py-1.5 text-sm" : "px-2.5 py-1 text-[11px]",
      active
        ? "bg-black text-white dark:bg-foreground dark:text-background"
        : "text-ink/70 hover:bg-black/5 dark:text-foreground/70 dark:hover:bg-white/10"
    );

  return (
    <div
      role="group"
      aria-label={current === "fr" ? "Langue de l'interface" : "Interface language"}
      data-testid="ui-lang-switch"
      className={cn("inline-flex shrink-0 overflow-hidden rounded-full border border-qcm-line dark:border-white/20", pending && "opacity-70", className)}
    >
      <button type="button" aria-pressed={current === "fr"} onClick={() => pick("fr")} className={seg(current === "fr")} data-testid="ui-lang-fr">
        FR
      </button>
      <button type="button" aria-pressed={current === "en"} onClick={() => pick("en")} className={seg(current === "en")} data-testid="ui-lang-en">
        EN
      </button>
    </div>
  );
}
