import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookOpen } from "lucide-react";

import { createAdminClient } from "@/lib/supabase/server";
import { ActivateButton } from "./activate-button";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Activate your access — Bimaristan" };

export default async function ActivatePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  // Look up the token to show what it gives access to.
  const admin = createAdminClient();
  const { data: tok } = await (admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          maybeSingle: <T>() => Promise<{ data: T | null }>;
        };
      };
    };
  })
    .from("book_tokens")
    .select("status, batch_name, qcm_faculties:faculty_id(name), qcm_years:year_id(label)")
    .eq("token", token)
    .maybeSingle<{
      status: string; batch_name: string;
      qcm_faculties: { name: string } | null;
      qcm_years: { label: string } | null;
    }>();

  if (!tok) notFound();

  const facultyName = tok.qcm_faculties?.name ?? "—";
  const yearLabel = tok.qcm_years?.label ?? "—";
  const isUsed = tok.status === "used";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f8f9fe] p-6 dark:bg-background">
      <div className="w-full max-w-md rounded-2xl border border-qcm-line bg-white p-8 shadow-sm dark:bg-card dark:border-white/10">
        {/* Header */}
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-qcm-blue text-white">
            <BookOpen className="size-7" />
          </span>
          <h1 className="text-2xl font-bold text-foreground"><T>Bimaristan Book Access</T></h1>
          <p className="text-sm text-qcm-muted dark:text-muted-foreground"><T>7-day QCM access included with your book</T></p>
        </div>

        {/* What they get */}
        <div className="mb-6 rounded-xl bg-qcm-blue/5 px-5 py-4 text-center">
          <p className="text-sm font-medium text-qcm-muted dark:text-muted-foreground"><T>Access for</T></p>
          <p className="mt-1 text-lg font-bold text-foreground"><T>{facultyName}</T></p>
          <p className="text-sm font-semibold text-qcm-blue"><T>{yearLabel}</T> <T>· 7 days</T></p>
        </div>

        {isUsed ? (
          <div className="rounded-lg bg-destructive/10 px-4 py-4 text-center text-sm font-medium text-destructive">
            <T>This code has already been used.</T><br /><T>Each code works once only.</T>
          </div>
        ) : (
          <ActivateButton token={token} />
        )}
      </div>
    </main>
  );
}
