"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Tag, X } from "lucide-react";

import { T, useT } from "@/components/i18n/lang-provider";
export type AppliedPromo = { code: string; original: number; discount: number; final: number; label: string };
type Preview = ({ ok: true } & AppliedPromo) | { ok: false; error: string };

const dz = (n: number) => `${Math.round(n).toLocaleString("en-US")} DZD`;

/**
 * "Have a promo code?" — checks the code on the server and shows the new price.
 * `check` is called again whenever `watch` changes (e.g. another plan is picked).
 */
export function PromoCodeField({
  check,
  watch,
  onChange,
  initialCode = null,
}: {
  check: (code: string) => Promise<Preview>;
  watch?: string;
  onChange: (applied: AppliedPromo | null) => void;
  /** A code to try straight away (e.g. a study-points code from a link). */
  initialCode?: string | null;
}) {
  const tUi = useT();
  const [open, setOpen] = useState(!!initialCode);
  const [code, setCode] = useState(initialCode ?? "");
  const [applied, setApplied] = useState<AppliedPromo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const first = useRef(true);

  function apply(c: string) {
    setError(null);
    start(async () => {
      const r = await check(c);
      if (r.ok) {
        const a = { code: r.code, original: r.original, discount: r.discount, final: r.final, label: r.label };
        setApplied(a);
        onChange(a);
      } else {
        setApplied(null);
        onChange(null);
        setError(r.error);
      }
    });
  }

  // a code passed in the link: try it once
  useEffect(() => {
    if (initialCode) apply(initialCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the item changed (another plan): check the same code again
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (applied) apply(applied.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch]);

  if (applied) {
    return (
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-500/30 dark:bg-emerald-500/10" data-testid="promo-applied">
        <Tag className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden />
        <div className="min-w-0 flex-1 text-emerald-900 dark:text-emerald-100">
          <p className="font-semibold">
            <T>{applied.code}</T> · <T>{applied.label}</T>
          </p>
          <p className="text-xs">
            <span className="line-through opacity-70"><T>{dz(applied.original)}</T></span> → <strong data-testid="promo-final">{applied.final > 0 ? dz(applied.final) : <T>{"Free"}</T>}</strong>{" "}
            (−<T>{dz(applied.discount)}</T>)
          </p>
        </div>
        <button
          type="button"
          aria-label={tUi("Remove the promo code")}
          data-testid="promo-remove"
          onClick={() => {
            setApplied(null);
            setCode("");
            onChange(null);
          }}
          className="shrink-0 text-emerald-800 hover:text-red-600 dark:text-emerald-200"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-qcm-blue hover:underline" data-testid="promo-open">
        <Tag className="size-4" aria-hidden /> <T>Have a promo code?</T>
      </button>
    );
  }

  return (
    <form
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.trim()) apply(code);
      }}
    >
      <div className="flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder={tUi("PROMO CODE")}
          autoCapitalize="characters"
          autoComplete="off"
          aria-label={tUi("Promo code")}
          data-testid="promo-input"
          className="h-10 min-w-0 flex-1 rounded-lg border border-qcm-line bg-card px-3 font-mono text-base uppercase tracking-wide text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
        />
        <button type="submit" disabled={pending || !code.trim()} data-testid="promo-apply" className="h-10 shrink-0 rounded-lg bg-qcm-blue px-4 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
          {pending ? "…" : <T>{"Apply"}</T>}
        </button>
      </div>
      {error && (
        <p className="mt-1.5 text-xs font-medium text-red-700 dark:text-red-300" role="alert" data-testid="promo-error">
          <T>{error}</T>
        </p>
      )}
    </form>
  );
}
