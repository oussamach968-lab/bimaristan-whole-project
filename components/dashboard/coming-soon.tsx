import { Construction } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";

import { T } from "@/components/i18n/lang-provider";
/** Lightweight placeholder so every sidebar link resolves to a real page. */
export function ComingSoon({ title }: { title: string }) {
  return (
    <DashboardShell title={title}>
      <div className="hairline flex min-h-[60vh] flex-col items-center justify-center rounded-card border bg-card text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-tint">
          <Construction className="size-8 text-primary" strokeWidth={1.75} />
        </span>
        <h2 className="mt-5 text-2xl font-semibold text-ink dark:text-foreground">
          <T>{title}</T>
        </h2>
        <p className="mt-2 max-w-sm text-ink/70 dark:text-foreground/70">
          <T>This section is coming soon. The Dashboard and My Wallet screens are
          fully built out.</T>
        </p>
      </div>
    </DashboardShell>
  );
}
