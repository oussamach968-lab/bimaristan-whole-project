import { cn } from "@/lib/utils";

import { T } from "@/components/i18n/lang-provider";
/** Shared card frame for the analytics blocks (matches the dashboard cards). */
export function AnalyticsCard({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLElement> & { as?: never }) {
  return (
    <section
      {...rest}
      className={cn(
        "hairline min-w-0 rounded-card border bg-card p-5 shadow-card sm:p-6",
        className
      )}
    >
      {children}
    </section>
  );
}

export function CardTitle({
  children,
  note,
}: {
  children: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h4 className="text-base font-medium text-ink dark:text-foreground sm:text-lg">
        {children}
      </h4>
      {note ? (
        <p className="text-xs text-qcm-muted dark:text-muted-foreground"><T>{note}</T></p>
      ) : null}
    </div>
  );
}
