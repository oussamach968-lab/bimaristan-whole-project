import type { Metadata } from "next";

import { OfflinePractice } from "@/components/qcm-offline/offline-practice";

export const metadata: Metadata = { title: "Offline MCQs — Bimaristan" };

/** Practise the MCQs saved on this phone. Works without internet (the app keeps this page). */
export default function OfflineQcmPracticePage() {
  return <OfflinePractice />;
}
