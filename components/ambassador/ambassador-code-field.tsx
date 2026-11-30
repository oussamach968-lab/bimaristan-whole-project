"use client";

import { useState, useTransition } from "react";
import { BadgeCheck, Heart, X } from "lucide-react";

import { previewAmbassadorCode } from "@/app/(app)/dashboard/subscribe/ambassador-actions";
import { T, useT } from "@/components/i18n/lang-provider";

/** "Support an ambassador": optional code box on the MCQ subscription page. The price doesn't change. */
export function AmbassadorCodeField({ onChange, fromLink }: { onChange: (code: string | null) => void; fromLink: string | null }) {
  const t = useT();
  const [value, setValue] = useState("");
  const [applied, setApplied] = useState<{ code: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const apply = () =>
    start(async () => {
      setError(null);
      const r = await previewAmbassadorCode(value);
      if (!r.ok) {
        setError(t(r.error));
        setApplied(null);
        onChange(null);
        return;
      }
      setApplied({ code: r.code, name: r.name });
      onChange(r.code);
    });

  return (
    <div className="mt-4 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="amb-field">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <Heart className="size-4 text-rose-500" aria-hidden /> <T>Ambassador code (optional)</T>
      </p>
      <p className="text-xs text-qcm-muted dark:text-muted-foreground"><T>Support the ambassador who told you about Bimaristan. Your price stays the same.</T></p>
      {applied ? (
        <p className="mt-2 flex items-center gap-2 text-sm font-medium text-qcm-teal" data-testid="amb-applied">
          <BadgeCheck className="size-4" aria-hidden /> {t("You support {name} ({code})", { name: applied.name, code: applied.code })}
          <button type="button" onClick={() => { setApplied(null); setValue(""); onChange(null); }} aria-label={t("Remove the code")} className="rounded p-1 text-qcm-muted hover:bg-black/5"><X className="size-3.5" /></button>
        </p>
      ) : (
        <>
          <div className="mt-2 flex gap-2">
            <input value={value} onChange={(e) => setValue(e.target.value.toUpperCase())} placeholder={t("e.g. AMINE")} maxLength={20} className="h-10 min-w-0 flex-1 rounded-lg border border-qcm-line bg-card px-3 text-sm uppercase text-foreground dark:border-white/15" data-testid="amb-input" />
            <button type="button" onClick={apply} disabled={pending || value.trim().length < 3} className="h-10 rounded-lg border border-qcm-line px-4 text-sm font-semibold text-foreground disabled:opacity-50 dark:border-white/15" data-testid="amb-apply"><T>Apply</T></button>
          </div>
          {fromLink && <p className="mt-2 text-xs text-qcm-muted" data-testid="amb-from-link">{t("You came from {name}'s link: they get credit unless you type another code.", { name: fromLink })}</p>}
          {error && <p role="alert" className="mt-2 text-sm text-destructive" data-testid="amb-error">{error}</p>}
        </>
      )}
    </div>
  );
}
