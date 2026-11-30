"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  EMPTY_NOTIFICATIONS,
  timeAgo,
  type NotificationItem,
  type NotificationsPayload,
} from "@/lib/notification-types";
import { NotificationIcon } from "@/components/notifications/notification-icon";

import { T, useT } from "@/components/i18n/lang-provider";
const POLL_MS = 3 * 60 * 1000;

async function fetchBell(sync: boolean): Promise<NotificationsPayload | null> {
  try {
    const res = await fetch(`/api/notifications?limit=8${sync ? "&sync=1" : ""}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as NotificationsPayload;
  } catch {
    return null;
  }
}

async function markRead(ids: string[] | null): Promise<void> {
  try {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids ? { ids } : {}),
    });
  } catch {
    /* the list refreshes on the next poll */
  }
}

/** The bell in the top bar: unread badge + the latest notifications. */
export function NotificationBell() {
  const tUi = useT();
  const router = useRouter();
  const [data, setData] = useState<NotificationsPayload>(EMPTY_NOTIFICATIONS);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async (sync: boolean) => {
    const next = await fetchBell(sync);
    if (next) setData(next);
  }, []);

  // First load works out anything new, then keep it fresh while the tab is visible.
  useEffect(() => {
    refresh(true);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") refresh(true);
    }, POLL_MS);
    const onVis = () => {
      if (document.visibilityState === "visible") refresh(true);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) refresh(false);
  }

  function openItem(n: NotificationItem) {
    setOpen(false);
    if (!n.read_at) {
      setData((d) => ({
        ...d,
        unread: Math.max(0, d.unread - 1),
        items: d.items.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)),
      }));
      void markRead([n.id]);
    }
    router.push(n.href && n.kind !== "flag_reply" ? n.href : "/dashboard/notifications");
  }

  function readAll() {
    setData((d) => ({
      ...d,
      unread: 0,
      items: d.items.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })),
    }));
    void markRead(null);
  }

  const unread = data.unread;
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="bell"
        className="relative inline-flex size-[38px] items-center justify-center rounded-card text-ink transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-foreground dark:hover:bg-white/10"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 ? (
          <span
            data-testid="bell-badge"
            className="absolute right-0.5 top-0.5 flex min-w-[17px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-[17px] text-white"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={tUi("Notifications")}
          data-testid="bell-panel"
          className="fixed inset-x-3 top-[62px] z-50 max-h-[calc(100dvh-80px)] overflow-hidden rounded-xl border border-qcm-line bg-card shadow-xl dark:border-white/15 sm:absolute sm:inset-x-auto sm:right-0 sm:top-[46px] sm:w-[400px]"
        >
          <div className="flex items-center justify-between border-b border-qcm-line px-4 py-3 dark:border-white/10">
            <p className="text-sm font-semibold text-foreground"><T>Notifications</T></p>
            {unread > 0 ? (
              <button type="button" onClick={readAll} className="inline-flex items-center gap-1 text-xs font-medium text-qcm-blue hover:underline" data-testid="bell-read-all">
                <CheckCheck className="size-3.5" aria-hidden /> <T>Mark all as read</T>
              </button>
            ) : null}
          </div>

          <div className="max-h-[min(70dvh,440px)] overflow-y-auto">
            {data.items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-qcm-muted dark:text-foreground/60">
                <T>You&apos;re all caught up. Nothing new right now.</T>
              </p>
            ) : (
              <ul>
                {data.items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openItem(n)}
                      data-testid="bell-item"
                      className={cn(
                        "flex w-full items-start gap-3 border-b border-qcm-line/60 px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-black/[0.03] dark:border-white/5 dark:hover:bg-white/5",
                        !n.read_at && "bg-qcm-tintbg/60 dark:bg-white/[0.04]"
                      )}
                    >
                      <NotificationIcon kind={n.kind} />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-semibold leading-snug text-foreground"><T>{n.title}</T></span>
                        {n.body ? (
                          <span className="mt-0.5 line-clamp-2 block break-words text-xs text-qcm-muted dark:text-foreground/65"><T>{n.body}</T></span>
                        ) : null}
                        <span className="mt-1 block text-[11px] text-qcm-muted dark:text-foreground/50"><T>{timeAgo(n.created_at)}</T></span>
                      </span>
                      {!n.read_at ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-qcm-blue" aria-label={tUi("Unread")} /> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Link
            href="/dashboard/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-qcm-line px-4 py-3 text-center text-sm font-medium text-qcm-blue hover:bg-black/[0.03] dark:border-white/10 dark:hover:bg-white/5"
          >
            <T>See all notifications</T>
          </Link>
        </div>
      ) : null}
    </div>
  );
}
