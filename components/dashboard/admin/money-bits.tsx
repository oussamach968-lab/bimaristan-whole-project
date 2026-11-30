import type { EventMethod } from "@/lib/payment-events";
import { EVENT_METHOD_LABEL } from "@/lib/payment-events";
import { formatDZ } from "@/lib/manual-payments";
import type { Totals } from "@/lib/admin-transactions";

const TONE: Record<EventMethod, string> = {
  wallet: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-200",
  slickpay: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-200",
  baridimob: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200",
  ccp: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200",
};

export function MethodBadge({ method }: { method: EventMethod }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[method]}`} data-testid="method-badge">
      {EVENT_METHOD_LABEL[method]}
    </span>
  );
}

export function when(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Total + one tile per way of paying. */
export function MethodTotals({ totals, label = "Total" }: { totals: Totals; label?: string }) {
  const methods: EventMethod[] = ["wallet", "slickpay", "baridimob", "ccp"];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5" data-testid="method-totals">
      <div className="col-span-2 rounded-xl border border-qcm-line bg-card p-4 sm:col-span-1 dark:border-white/10">
        <p className="text-xs font-medium uppercase tracking-wide text-qcm-muted dark:text-muted-foreground">{label}</p>
        <p className="mt-1 text-xl font-bold text-foreground" data-testid="total-amount">{formatDZ(totals.amount)}</p>
        <p className="text-xs text-qcm-muted dark:text-muted-foreground">{totals.count} payment{totals.count === 1 ? "" : "s"}</p>
      </div>
      {methods.map((m) => (
        <div key={m} className="min-w-0 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid={`total-${m}`}>
          <MethodBadge method={m} />
          <p className="mt-2 truncate text-base font-bold text-foreground">{formatDZ(totals.byMethod[m].amount)}</p>
          <p className="text-xs text-qcm-muted dark:text-muted-foreground">{totals.byMethod[m].count} payment{totals.byMethod[m].count === 1 ? "" : "s"}</p>
        </div>
      ))}
    </div>
  );
}
