"use client";

import { useActionState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestPasswordReset, type ForgotResult } from "@/app/forgot-password/actions";

import { T } from "@/components/i18n/lang-provider";
export function ForgotPasswordForm({ expired }: { expired?: boolean }) {
  const [state, formAction, pending] = useActionState<ForgotResult, FormData>(requestPasswordReset, undefined);

  return (
    <div className="mx-auto flex w-full max-w-[484px] flex-col px-5 pb-16 pt-14 sm:px-0 lg:pt-[120px]">
      <h1 className="text-[32px] font-semibold text-ink dark:text-foreground"><T>Forgot your password?</T></h1>
      <p className="mt-3 text-[15px] text-ink/70 dark:text-foreground/70">
        <T>Enter the email you signed up with and we&apos;ll send you a link to choose a new password.</T>
      </p>

      {expired && !state && (
        <p role="alert" className="mt-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          <T>That reset link is invalid or has expired. Request a new one below.</T>
        </p>
      )}

      {state?.ok ? (
        <div role="status" className="mt-8 flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          <MailCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p>
            <T>If an account exists for that email, a reset link is on its way. Check your inbox (and the spam folder). The link
            works once and expires after a short time.</T>
          </p>
        </div>
      ) : (
        <form action={formAction} className="mt-8 flex flex-col">
          <Label htmlFor="email"><T>Email address</T></Label>
          <Input id="email" name="email" type="email" autoComplete="email" placeholder="example@gmail.com" className="mt-2" required />
          {state && !state.ok && (
            <p role="alert" className="mt-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
              <T>{state.error}</T>
            </p>
          )}
          <Button type="submit" variant="submit" size="xl" className="mt-7" disabled={pending}>
            {pending ? <T>{"Sending…"}</T> : <T>{"Send reset link"}</T>}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-[15px] text-ink dark:text-foreground">
        <Link href="/login" className="font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <T>Back to sign in</T>
        </Link>
      </p>
    </div>
  );
}
