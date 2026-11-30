import type { Metadata } from "next";

import { OfflineShelf } from "@/components/books/offline-shelf";

export const metadata: Metadata = { title: "Offline books — Bimaristan" };

/** Books saved on this phone. Works without internet (the app keeps this page). */
export default function OfflineBooksPage() {
  return <OfflineShelf />;
}
