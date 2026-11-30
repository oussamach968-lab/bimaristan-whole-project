"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, CheckCircle2, Loader2 } from "lucide-react";

import { activateToken } from "./activate-action";

import { T } from "@/components/i18n/lang-provider";
export function ActivateButton({ token }: { token: string }) {
  const router = useRouter();
  const [done, setDone] = useState<{ facultyName: string; yearLabel: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function activate() {
    setError(null);
    startTransition(async () => {
      const res = await activateToken(token);
      if (res.ok) setDone({ facultyName: res.facultyName, yearLabel: res.yearLabel });
      else if (res.error === "Please sign in first.") {
        router.push(`/login?next=/activate/${token}`);
      } else {
        setError(res.error);
      }
    });
  }

  if (done) {
    return (
      <div className="text-center">
        <CheckCircle2 className="mx-auto size-14 text-qcm-teal" />
        <h2 className="mt-4 text-2xl font-bold text-foreground"><T>You're in!</T></h2>
        <p className="mt-2 text-qcm-muted dark:text-muted-foreground">
          <T>7 days of QCM access activated for</T><br />
          <span className="font-semibold text-foreground"><T>{done.facultyName}</T> · <T>{done.yearLabel}</T></span>
        </p>
        <button
          onClick={() => router.push("/dashboard/qcm")}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-8 py-3 font-semibold text-white hover:bg-qcm-blue/90"
        >
          <BookOpen className="size-4" /> <T>Go to QCMs</T>
        </button>
      </div>
    );
  }

  return (
    <div className="text-center">
      {error && (
        <div className="mb-5 rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          <T>{error}</T>
        </div>
      )}
      <button
        onClick={activate}
        disabled={pending}
        className="inline-flex items-center gap-2 rounded-lg bg-qcm-blue px-10 py-3 text-lg font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
      >
        {pending ? <Loader2 className="size-5 animate-spin" /> : <BookOpen className="size-5" />}
        {pending ? <T>{"Activating…"}</T> : <T>{"Activate 7-day access"}</T>}
      </button>
      <p className="mt-3 text-xs text-qcm-muted dark:text-muted-foreground">
        <T>You'll be signed in automatically. Each code works once.</T>
      </p>
    </div>
  );
}
