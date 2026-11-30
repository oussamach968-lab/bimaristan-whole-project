import { T } from "@/components/i18n/lang-provider";
function Bone({ className }: { className: string }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse rounded-md bg-black/10 dark:bg-white/10 ${className}`}
    />
  );
}

/** Placeholder while the analytics load (server-safe, no hooks). */
export function AnalyticsSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      <span className="sr-only"><T>Loading your QCM analytics…</T></span>
      <Bone className="h-7 w-48" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="hairline rounded-card border bg-card p-5 shadow-card">
            <Bone className="h-9 w-40" />
            <Bone className="mt-4 h-8 w-24" />
            <Bone className="mt-3 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="hairline rounded-card border bg-card p-5 shadow-card sm:p-6">
        <Bone className="h-5 w-56" />
        <Bone className="mt-5 h-[120px] w-full" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="hairline rounded-card border bg-card p-5 shadow-card sm:p-6">
          <Bone className="h-5 w-40" />
          <Bone className="mt-5 h-[160px] w-full" />
        </div>
        <div className="hairline rounded-card border bg-card p-5 shadow-card sm:p-6">
          <Bone className="h-5 w-40" />
          <Bone className="mt-5 h-[160px] w-full" />
        </div>
      </div>
    </div>
  );
}
