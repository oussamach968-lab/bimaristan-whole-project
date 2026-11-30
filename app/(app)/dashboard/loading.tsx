export default function DashboardLoading() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-4">
        {/* Animated logo mark */}
        <div className="relative flex size-14 items-center justify-center rounded-2xl bg-qcm-blue shadow-lg">
          <svg viewBox="0 0 28 28" fill="none" className="size-7 animate-pulse" aria-hidden>
            <path d="M4 14C4 8.477 8.477 4 14 4s10 4.477 10 10-4.477 10-10 10S4 19.523 4 14Z" stroke="white" strokeWidth="2.5"/>
            <path d="M10 14h8M14 10v8" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
          </svg>
        </div>
        {/* Spinner bar */}
        <div className="h-1 w-40 overflow-hidden rounded-full bg-qcm-line dark:bg-white/10">
          <div className="h-full w-1/2 animate-[slide_1s_ease-in-out_infinite] rounded-full bg-qcm-blue" />
        </div>
      </div>
    </div>
  );
}
