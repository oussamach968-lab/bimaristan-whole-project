"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CloudDownload, WifiOff } from "lucide-react";

import { T } from "@/components/i18n/lang-provider";
import { isPhone, listSavedLessons, offlineQcmSupported, recheckOfflineQcm } from "@/lib/offline-qcm";

/** On phones: a way to the offline MCQs (download / practise without internet). */
export function OfflineQcmCard() {
  const [show, setShow] = useState(false);
  const [saved, setSaved] = useState(0);
  useEffect(() => {
    if (!offlineQcmSupported() || !isPhone()) return;
    setShow(true);
    void (async () => {
      await recheckOfflineQcm().catch(() => null);
      const rows = await listSavedLessons();
      setSaved(rows.reduce((n, l) => n + l.count, 0));
    })();
  }, []);
  if (!show) return null;
  return (
    <section className="mt-4 flex items-center gap-3 rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10" data-testid="offline-qcm-card">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-qcm-blue/10 text-qcm-blue">
        <WifiOff className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground"><T>Offline MCQs</T></p>
        <p className="text-xs text-qcm-muted dark:text-foreground/60">
          {saved ? <>{saved} <T>questions saved on this device</T></> : <T>Download MCQs and practise without internet</T>}
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-1.5">
        {saved > 0 && (
          <Link href="/offline-qcm" className="rounded-lg bg-qcm-blue px-3 py-1.5 text-center text-xs font-semibold text-white" data-testid="offline-qcm-practise"><T>Practise</T></Link>
        )}
        <Link href="/dashboard/qcm/offline" className="inline-flex items-center justify-center gap-1 rounded-lg border border-qcm-line px-3 py-1.5 text-xs font-semibold text-foreground dark:border-white/15" data-testid="offline-qcm-manage">
          <CloudDownload className="size-3.5" aria-hidden /> <T>Download</T>
        </Link>
      </div>
    </section>
  );
}
