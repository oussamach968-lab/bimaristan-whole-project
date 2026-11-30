"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updatePassword, type ResetResult } from "@/app/reset-password/actions";

import { T } from "@/components/i18n/lang-provider";
export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState<ResetResult, FormData>(updatePassword, undefined);
  return (
    <div className="mx-auto flex w-full max-w-[484px] flex-col px-5 pb-16 pt-14 sm:px-0 lg:pt-[120px]">
      <h1 className="text-[32px] font-semibold text-ink dark:text-foreground"><T>Choose a new password</T></h1>
      <p className="mt-3 text-[15px] text-ink/70 dark:text-foreground/70"><T>At least 8 characters. You&apos;ll sign in again afterwards.</T></p>
      <form action={formAction} className="mt-8 flex flex-col">
        <Label htmlFor="password"><T>New password</T></Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} className="mt-2" required />
        <Label htmlFor="confirm" className="mt-6"><T>Confirm new password</T></Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} className="mt-2" required />
        {state?.error && (
          <p role="alert" className="mt-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
            <T>{state.error}</T>
          </p>
        )}
        <Button type="submit" variant="submit" size="xl" className="mt-7" disabled={pending}>
          {pending ? <T>{"Saving…"}</T> : <T>{"Save new password"}</T>}
        </Button>
      </form>
    </div>
  );
}
