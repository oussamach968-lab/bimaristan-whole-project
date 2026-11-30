export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6" aria-busy="true" aria-label="Loading your exam">
      <div className="h-8 w-1/2 animate-pulse rounded-btn bg-tint" />
      <div className="h-48 animate-pulse rounded-card bg-tint" />
      <div className="h-12 animate-pulse rounded-card bg-tint" />
      <div className="h-12 animate-pulse rounded-card bg-tint" />
    </div>
  );
}
