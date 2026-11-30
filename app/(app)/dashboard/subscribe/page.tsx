import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { getSubFaculties, getSubYears, getActivePlans } from "@/lib/subscription-loader";
import { getStudentPlanScope } from "@/lib/subscription-scope";
import { adminDb, methodsOf, resolveSubscriptionPayee } from "@/lib/manual-payments";
import { SubscribePicker } from "./subscribe-picker";
import { buyerCount } from "@/lib/buyer-counts";
import { BuyerCount } from "@/components/shared/buyer-count";
import { cookies } from "next/headers";
import { REF_COOKIE, ambassadorByCode } from "@/lib/ambassadors";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Subscribe — Bimaristan" };

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl rounded-xl border border-qcm-line bg-qcm-tintbg p-6 text-center dark:border-white/15 dark:bg-tint">
      <h2 className="text-lg font-semibold text-ink dark:text-foreground"><T>{title}</T></h2>
      <div className="mt-2 text-sm text-qcm-muted dark:text-muted-foreground">{children}</div>
    </div>
  );
}

export default async function SubscribePage({ searchParams }: { searchParams: Promise<{ promo?: string }> }) {
  const user = await requireUser();
  const promoParam = String((await searchParams).promo ?? "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30) || null;

  // Staff / admins keep the full picker (to test and support any plan).
  if (user.role !== "student") {
    const [faculties, years, plans] = await Promise.all([
      getSubFaculties(),
      getSubYears(),
      getActivePlans(),
    ]);
    return (
      <DashboardShell title="Subscribe" subtitle="Unlock the QCM question bank">
        <SubscribePicker faculties={faculties} years={years} plans={plans} />
      </DashboardShell>
    );
  }

  // Students: only the plans for their own academic group.
  const scope = await getStudentPlanScope(user.id);
  if (scope.state === "incomplete") redirect("/onboarding");

  if (scope.state !== "ok") {
    return (
      <DashboardShell title="Subscribe" subtitle="Unlock the QCM question bank">
        {scope.state === "unlinked" ? (
          <Notice title="Plans for your year aren't available yet">
            <p><T>{scope.label}</T></p>
            <p className="mt-1"><T>We&apos;re still adding QCM content for your year. Check back soon.</T></p>
          </Notice>
        ) : (
          <Notice title="We couldn't load your academic profile">
            <p><T>Please refresh the page in a moment.</T></p>
          </Notice>
        )}
      </DashboardShell>
    );
  }

  const [allPlans, buyers] = await Promise.all([getActivePlans(), buyerCount("qcm")]);
  // came from an ambassador's link?
  const refCode = (await cookies()).get(REF_COOKIE)?.value ?? null;
  const ref = refCode ? await ambassadorByCode(refCode) : null;
  const refName = ref && ref.user_id !== user.id ? ref.name : null;
  const plans = allPlans.filter(
    (p) => p.facultyId === scope.facultyId && p.yearId === scope.yearId
  );

  // BaridiMob / CCP: possible when the faculty's responsible (or the super admin) has an account.
  const manual = methodsOf((await resolveSubscriptionPayee(scope.facultyId))?.account ?? null);
  const { data: openRows } = await adminDb()
    .from("manual_payments")
    .select("id")
    .eq("student_id", user.id)
    .eq("kind", "subscription")
    .in("status", ["awaiting_proof", "submitted"])
    .limit(1);
  const openPaymentId = ((openRows ?? []) as { id: string }[])[0]?.id ?? null;

  return (
    <DashboardShell title="Subscribe" subtitle="Unlock the QCM question bank">
      <div className="mx-auto mb-4 flex max-w-3xl justify-center">
        <BuyerCount count={buyers} kind="subscribed" className="rounded-full border border-qcm-line bg-card px-3 py-1.5 text-foreground dark:border-white/10" />
      </div>
      <SubscribePicker
        faculties={[]}
        years={[]}
        plans={plans}
        manual={manual}
        openPaymentId={openPaymentId}
        refName={refName}
        initialPromo={promoParam}
        scope={{ facultyId: scope.facultyId, yearId: scope.yearId, label: scope.label }}
      />
      <p className="mx-auto mt-4 max-w-3xl text-center text-xs text-qcm-muted dark:text-muted-foreground">
        <T>Wrong year?</T>{" "}
        <Link href="/dashboard/settings" className="font-medium text-primary underline">
          <T>Update your academic profile</T>
        </Link>
        .
      </p>
    </DashboardShell>
  );
}
