"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { useT } from "@/components/i18n/lang-provider";

export function CopyBox({ value, testId, big }: { value: string; testId?: string; big?: boolean }) {
  const t = useT();
  const [ok, setOk] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-lg border border-qcm-line bg-black/[0.02] p-1.5 pl-3 dark:border-white/15 dark:bg-white/5">
      <code className={`min-w-0 flex-1 truncate ${big ? "text-lg font-black tracking-wider" : "text-sm"} text-foreground`} data-testid={testId}>{value}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
          } catch {
            /* old browser */
          }
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        }}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-qcm-blue px-3 text-xs font-semibold text-white"
      >
        {ok ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {ok ? t("Copied") : t("Copy")}
      </button>
    </div>
  );
}
