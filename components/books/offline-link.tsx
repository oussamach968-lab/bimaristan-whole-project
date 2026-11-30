"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CloudDownload } from "lucide-react";

import { T } from "@/components/i18n/lang-provider";
import { isMobileDevice, listSaved, offlineSupported, recheckSaved } from "@/lib/offline-books";

/** On phones: the way to the books saved for offline reading (and a quick access check). */
export function OfflineLink() {
  const [show, setShow] = useState(false);
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!offlineSupported()) return;
    const mobile = isMobileDevice();
    void (async () => {
      await recheckSaved().catch(() => null);
      const rows = await listSaved();
      setCount(rows.length);
      setShow(mobile || rows.length > 0);
    })();
  }, []);
  if (!show) return null;
  return (
    <Link href="/offline-books" className="inline-flex items-center gap-2 rounded-full border border-[#7a3b1d] px-4 py-2 text-sm font-semibold text-[#7a3b1d] dark:border-[#e7c9a0] dark:text-[#e7c9a0]" data-testid="offline-link">
      <CloudDownload className="size-4" aria-hidden /> <T>Offline books</T> {count > 0 ? `(${count})` : ""}
    </Link>
  );
}
