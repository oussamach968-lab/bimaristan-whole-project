"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";

import { tf, translate, type Lang } from "@/lib/i18n/core";

const LangContext = createContext<Lang>("en");

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

/** For client components: const t = useT(); t("Save"). */
export function useT() {
  const lang = useLang();
  return useCallback((s: string, vars?: Record<string, string | number>) => (vars ? tf(lang, s, vars) : translate(lang, s)), [lang]);
}

/**
 * Wrap interface text: <T>Start session</T>. Works in server and client components.
 * Anything that is not plain text (an element, a number) is shown unchanged.
 */
export function T({ children }: { children?: ReactNode }) {
  const lang = useLang();
  if (typeof children === "string") return <>{translate(lang, children)}</>;
  if (Array.isArray(children) && children.every((c) => typeof c === "string" || typeof c === "number")) {
    return <>{translate(lang, children.join(""))}</>;
  }
  return <>{children}</>;
}
