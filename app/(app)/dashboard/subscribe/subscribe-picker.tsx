"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  DURATION_LABEL,
  type PlanDuration,
  type SubFaculty,
  type SubYear,
  type SubPlan,
} from "@/lib/subscription-types";
import { startSubscription, paySubscriptionWithWallet } from "./actions";
import { startManualSubscription } from "../payments/actions";
import { previewPromo } from "../promo-actions";
import { supportAmbassador } from "./ambassador-actions";
import { AmbassadorCodeField } from "@/components/ambassador/ambassador-code-field";
import { PromoCodeField, type AppliedPromo } from "@/components/dashboard/promo/promo-code-field";

import { T, useT } from "@/components/i18n/lang-provider";
const DURATION_ORDER: PlanDuration[] = ["1month", "6months", "1year"];

export function SubscribePicker({
  faculties,
  years,
  plans,
  scope,
  manual = [],
  openPaymentId = null,
  refName = null,
  initialPromo = null,
}: {
  faculties: SubFaculty[];
  years: SubYear[];
  plans: SubPlan[];
  /** Student view: faculty + year are fixed by their academic profile. */
  scope?: { facultyId: string; yearId: string; label: string };
  /** BaridiMob / CCP ways available for this student's faculty. */
  manual?: ("baridimob" | "ccp")[];
  /** A BaridiMob / CCP payment the student already started. */
  openPaymentId?: string | null;
  /** The ambassador whose link the student came from. */
  refName?: string | null;
  /** A promo code from the link (?promo=), e.g. a study-points code. */
  initialPromo?: string | null;
}) {
  const tUi = useT();
  const [facultyId, setFacultyId] = useState<string | null>(scope?.facultyId ?? null);
  const [yearId, setYearId] = useState<string | null>(scope?.yearId ?? null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [promo, setPromo] = useState<AppliedPromo | null>(null);
  const freeWithCode = !!promo && promo.final <= 0;
  const [ambCode, setAmbCode] = useState<string | null>(null);
  /** Before any payment: credit the ambassador (typed code, else the link). Stops only on a bad typed code. */
  const ambassadorOk = async () => {
    const r = await supportAmbassador(ambCode).catch(() => ({ ok: true as const }));
    if (!r.ok) setError(r.error);
    return r.ok;
  };

  const facultyYears = useMemo(
    () => years.filter((y) => y.facultyId === facultyId),
    [years, facultyId]
  );
  const availablePlans = useMemo(
    () =>
      plans
        .filter((p) => p.facultyId === facultyId && p.yearId === yearId)
        .sort(
          (a, b) => DURATION_ORDER.indexOf(a.duration) - DURATION_ORDER.indexOf(b.duration)
        ),
    [plans, facultyId, yearId]
  );

  function goToPayment() {
    if (!planId) return;
    setError(null);
    startTransition(async () => {
      if (!(await ambassadorOk())) return;
      const res = await startSubscription(planId, promo?.code ?? null);
      if (!res.ok) setError(res.error);
      else window.location.href = res.paymentUrl; // redirect to SATIM (or home when a code made it free)
    });
  }

  const [pickingManual, setPickingManual] = useState(false);
  function payManually(method: "baridimob" | "ccp") {
    if (!planId) return;
    setError(null);
    startTransition(async () => {
      if (!(await ambassadorOk())) return;
      const res = await startManualSubscription(planId, method, promo?.code ?? null);
      if (!res.ok) setError(res.error);
      else router.push(`/dashboard/payments/${res.paymentId}`);
    });
  }

  function payWithWallet() {
    if (!planId) return;
    setError(null);
    startTransition(async () => {
      if (!(await ambassadorOk())) return;
      const res = await paySubscriptionWithWallet(planId, promo?.code ?? null);
      if (!res.ok) setError(res.error);
      else router.push("/dashboard/qcm");
    });
  }

  return (
    <div className="mx-auto max-w-3xl">
      {scope && (
        <p className="mb-6 rounded-xl bg-qcm-tintbg px-4 py-3 text-sm font-medium text-foreground dark:bg-tint">
          <T>Plans for </T><T>{scope.label}</T>
        </p>
      )}

      {/* Step 1: Faculty */}
      {!scope && (
      <Section step={1} title={tUi("Choose your faculty")}>
        <div className="flex flex-wrap gap-3">
          {faculties.length === 0 && (
            <p className="text-sm text-qcm-muted dark:text-muted-foreground"><T>No faculties available yet.</T></p>
          )}
          {faculties.map((f) => (
            <Chip
              key={f.id}
              active={facultyId === f.id}
              onClick={() => {
                setFacultyId(f.id);
                setYearId(null);
                setPlanId(null);
              }}
            >
              <T>{f.name}</T>
            </Chip>
          ))}
        </div>
      </Section>
      )}

      {/* Step 2: Year */}
      {!scope && facultyId && (
        <Section step={2} title={tUi("Choose your year")}>
          <div className="flex flex-wrap gap-3">
            {facultyYears.length === 0 && (
              <p className="text-sm text-qcm-muted dark:text-muted-foreground"><T>No years for this faculty yet.</T></p>
            )}
            {facultyYears.map((y) => (
              <Chip
                key={y.id}
                active={yearId === y.id}
                onClick={() => {
                  setYearId(y.id);
                  setPlanId(null);
                }}
              >
                <T>{y.label}</T>
              </Chip>
            ))}
          </div>
        </Section>
      )}

      {/* Step 3: Plan/duration */}
      {facultyId && yearId && (
        <Section step={scope ? 1 : 3} title={tUi("Choose your plan")}>
          {availablePlans.length === 0 ? (
            <p className="text-sm text-qcm-muted dark:text-muted-foreground">
              {scope ? <T>{"No plans set yet."}</T> : <T>{"No plans set for this faculty & year yet."}</T>}
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              {availablePlans.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPlanId(p.id)}
                  className={cn(
                    "flex flex-col items-start rounded-xl border p-5 text-left transition-colors",
                    planId === p.id
                      ? "border-qcm-blue bg-qcm-tintbg dark:bg-tint"
                      : "border-qcm-line hover:border-qcm-blue/40 dark:border-white/15"
                  )}
                >
                  <span className="text-sm font-medium text-qcm-muted dark:text-muted-foreground">
                    <T>{DURATION_LABEL[p.duration]}</T>
                  </span>
                  <span className="mt-2 text-2xl font-bold text-foreground">
                    <T>{p.price.toLocaleString()}</T>{" "}
                    <span className="text-base font-medium"><T>DZD</T></span>
                  </span>
                  {planId === p.id && (
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-qcm-blue">
                      <Check className="size-3.5" /> <T>Selected</T>
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </Section>
      )}

      {planId && (
        <PromoCodeField watch={planId} onChange={setPromo} initialCode={initialPromo} check={(c) => previewPromo(c, { kind: "subscription", refId: planId })} />
      )}
      {planId && <AmbassadorCodeField onChange={setAmbCode} fromLink={refName} />}

      {error && (
        <p className="mt-4 rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          <T>{error}</T>
        </p>
      )}

      <button
        onClick={goToPayment}
        disabled={!planId || pending}
        className="mt-8 inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-qcm-blue text-base font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-50"
      >
        {pending && <Loader2 className="size-5 animate-spin" />}
        {pending ? (freeWithCode ? <T>{"Activating…"}</T> : <T>{"Redirecting to payment…"}</T>) : freeWithCode ? <T>{"Get it free with this code"}</T> : <T>{"Continue to payment"}</T>}
      </button>
      {!freeWithCode && (
      <button
        onClick={payWithWallet}
        disabled={!planId || pending}
        className="mt-3 inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl border border-qcm-blue text-base font-semibold text-qcm-blue hover:bg-qcm-blue/5 disabled:opacity-50"
      >
        <T>Pay with wallet</T>
      </button>
      )}
      {openPaymentId && (
        <Link
          href={`/dashboard/payments/${openPaymentId}`}
          data-testid="open-payment"
          className="mt-3 flex h-14 w-full items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-3 text-center text-sm font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <T>You have a BaridiMob / CCP payment in progress. Continue</T>
        </Link>
      )}
      {manual.length > 0 && !openPaymentId && !freeWithCode && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setPickingManual((v) => !v)}
            disabled={!planId || pending}
            data-testid="pay-manual"
            className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl border border-qcm-blue text-base font-semibold text-qcm-blue hover:bg-qcm-blue/5 disabled:opacity-50"
          >
            <T>Pay with BaridiMob / CCP</T>
          </button>
          {pickingManual && planId && (
            <div className="mt-2 flex flex-col gap-2 rounded-xl border border-qcm-line p-3 dark:border-white/15" data-testid="manual-picker">
              {manual.includes("baridimob") && (
                <button type="button" onClick={() => payManually("baridimob")} disabled={pending} data-testid="manual-baridimob" className="rounded-lg bg-qcm-blue/10 px-3 py-3 text-left text-sm font-semibold text-qcm-blue hover:bg-qcm-blue/15 disabled:opacity-60">
                  <T>BaridiMob </T><span className="block text-xs font-normal text-qcm-muted dark:text-muted-foreground"><T>You have 20 minutes to send the proof</T></span>
                </button>
              )}
              {manual.includes("ccp") && (
                <button type="button" onClick={() => payManually("ccp")} disabled={pending} data-testid="manual-ccp" className="rounded-lg bg-qcm-blue/10 px-3 py-3 text-left text-sm font-semibold text-qcm-blue hover:bg-qcm-blue/15 disabled:opacity-60">
                  <T>CCP </T><span className="block text-xs font-normal text-qcm-muted dark:text-muted-foreground"><T>You have 24 hours to send the proof</T></span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
      <p className="mt-3 text-center text-xs text-qcm-muted dark:text-muted-foreground">
        <T>You'll be redirected to SATIM to pay securely, or use your wallet balance
        to activate instantly.</T>
      </p>
    </div>
  );
}

function Section({
  step,
  title,
  children,
}: {
  step: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-8 first:mt-0">
      <div className="mb-3 flex items-center gap-3">
        <span className="flex size-7 items-center justify-center rounded-full bg-qcm-blue text-sm font-bold text-white">
          {step}
        </span>
        <h2 className="text-lg font-semibold text-foreground"><T>{title}</T></h2>
      </div>
      {children}
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-full border px-5 py-2.5 text-sm font-medium transition-colors",
        active
          ? "border-qcm-blue bg-qcm-blue text-white"
          : "border-qcm-line text-foreground hover:border-qcm-blue/40 dark:border-white/15"
      )}
    >
      {children}
    </button>
  );
}
