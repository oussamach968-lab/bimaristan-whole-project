"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";

import { GoogleButton } from "@/components/auth/google-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EASE } from "@/components/shared/motion";
import { cn } from "@/lib/utils";
import { signIn, signUp, type AuthResult } from "@/app/login/actions";

import { UiLangSwitch } from "@/components/i18n/ui-lang-switch";
import { T, useT } from "@/components/i18n/lang-provider";
type Mode = "signin" | "signup";

/**
 * Figma nodes 31:536–31:740 — right half of the login screen:
 * "Sign in / Sign up" tabs (active = #2563EB with blue underline over a
 * hairline rule), Google button, "OR WITH EMAIL" line divider, #E5EEFF
 * inputs, black 52px submit, and the create-account footer line.
 */
export function AuthPanel() {
  const tUi = useT();
  const [mode, setMode] = useState<Mode>("signin");
  const reduce = useReducedMotion();
  const isSignin = mode === "signin";

  const action = isSignin ? signIn : signUp;
  const [state, formAction, pending] = useActionState<AuthResult, FormData>(
    action,
    undefined
  );

  return (
    <div className="mx-auto flex w-full max-w-[484px] flex-col px-5 pb-16 pt-14 sm:px-0 lg:pt-[88px]">
      <div className="mb-6 flex justify-end">
        <UiLangSwitch />
      </div>
      {/* Tabs */}
      <div
        role="tablist"
        aria-label={tUi("Authentication")}
        className="relative grid grid-cols-2 text-center"
      >
        {(
          [
            { key: "signin", label: "Sign in" },
            { key: "signup", label: "Sign up" },
          ] as const
        ).map((tab) => {
          const active = mode === tab.key;
          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={active}
              aria-controls="auth-form"
              onClick={() => setMode(tab.key)}
              className={cn(
                "relative pb-4 text-[26px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-price",
                active
                  ? "text-primary"
                  : "text-ink hover:text-ink/70 dark:text-foreground dark:hover:text-foreground/70"
              )}
            >
              <T>{tab.label}</T>
              {active && (
                <motion.span
                  layoutId={reduce ? undefined : "auth-tab-underline"}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="absolute inset-x-0 -bottom-px h-[2px] bg-primary"
                  aria-hidden
                />
              )}
            </button>
          );
        })}
        {/* Hairline rule under both tabs (Figma Vector 5) */}
        <span className="hairline-divider absolute bottom-0 left-0" aria-hidden />
      </div>

      {/* Google sign-in (requires Google provider enabled in Supabase) */}
      <GoogleButton className="mt-8" />

      {/* OR WITH EMAIL divider (Figma Vectors 7/8) */}
      <div className="mt-8 flex items-center gap-4" aria-hidden>
        <span className="hairline-divider flex-1" />
        <span className="text-[15px] text-ink dark:text-foreground">
          <T>OR WITH EMAIL</T>
        </span>
        <span className="hairline-divider flex-1" />
      </div>

      {/* Form */}
      <form
        id="auth-form"
        role="tabpanel"
        action={formAction}
        className="mt-8 flex flex-col"
      >
        {!isSignin && (
          <div className="mb-6">
            <Label htmlFor="fullname"><T>Full name</T></Label>
            <Input
              id="fullname"
              name="full_name"
              autoComplete="name"
              placeholder={tUi("Your full name")}
              className="mt-2"
              required
            />
          </div>
        )}

        <div>
          <Label htmlFor="email"><T>Email address</T></Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="example@gmail.com"
            className="mt-2"
            required
          />
        </div>

        <div className="mt-6">
          <div className="flex items-center justify-between">
            <Label htmlFor="password"><T>Password</T></Label>
            {isSignin && (
              <Link
                href="/forgot-password"
                className="text-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <T>Forgot password ?</T>
              </Link>
            )}
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={isSignin ? "current-password" : "new-password"}
            placeholder="**************"
            className="mt-2"
            required
          />
        </div>

        {state?.error && (
          <p
            role="alert"
            className="mt-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
          >
            <T>{state.error}</T>
          </p>
        )}

        <Button
          type="submit"
          variant="submit"
          size="xl"
          className="mt-7"
          disabled={pending}
        >
          {pending
            ? isSignin
              ? <T>{"Signing in…"}</T>
              : <T>{"Creating account…"}</T>
            : isSignin
              ? <T>{"Sign in"}</T>
              : <T>{"Sign up"}</T>}
        </Button>
      </form>

      {/* Footer line */}
      <p className="mt-6 text-center text-[15px] text-ink dark:text-foreground">
        {isSignin ? <T>{"Don’t have an account ? "}</T> : <T>{"Already have an account ? "}</T>}
        <button
          type="button"
          onClick={() => setMode(isSignin ? "signup" : "signin")}
          className="font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {isSignin ? <T>{"Create an account"}</T> : <T>{"Sign in"}</T>}
        </button>
      </p>
    </div>
  );
}
