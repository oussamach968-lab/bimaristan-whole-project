"use client";

import { T } from "./lang-provider";
import { UiLangSwitch } from "./ui-lang-switch";

/** Settings: choose the interface language. Saved on the account. */
export function LanguageCard() {
  return (
    <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10" data-testid="language-card">
      <h2 className="text-lg font-semibold text-foreground"><T>Language</T></h2>
      <p className="mt-2 text-sm text-qcm-muted dark:text-foreground/60">
        <T>Choose the language of the menus and buttons. Questions keep their own FR / EN switch.</T>
      </p>
      <UiLangSwitch size="md" className="mt-4" />
    </section>
  );
}
