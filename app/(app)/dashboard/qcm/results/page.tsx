import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ResultsView } from "@/components/dashboard/qcm/results-view";

export const metadata: Metadata = {
  title: "Session Results — Bimaristan",
};

/** Figma frame 77:539 — "QCM results page" */
export default function ResultsPage() {
  return (
    <DashboardShell title="QCM Bank" subtitle="Results" compact>
      <ResultsView />
    </DashboardShell>
  );
}
