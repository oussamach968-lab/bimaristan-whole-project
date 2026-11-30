"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { timeAgo, type NotificationItem, type NotificationsPayload } from "@/lib/notification-types";
import { NotificationIcon } from "@/components/notifications/notification-icon";
import { FlagReplyCard } from "@/components/notifications/flag-reply-card";

import { T, useT } from "@/components/i18n/lang-provider";
const PAGE = 20;

async function post(ids: string[] | null) {
  try {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids ? { ids } : {}),
    });
  } catch {
    /* ignore */
  }
}

export function NotificationsList({ initial }: { initial: NotificationsPayload }) {
  const tUi = useT();
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [busy, setBusy] = useState(false);
  const unread = items.filter((i) => !i.read_at).length;
  const shown = filter === "unread" ? items.filter((i) => !i.read_at) : items;

  function markOne(n: NotificationItem) {
    if (n.read_at) return;
    setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
    void post([n.id]);
  }

  function open(n: NotificationItem) {
    markOne(n);
    if (n.href && n.kind !== "flag_reply") router.push(n.href);
  }

  function readAll() {
    setItems((xs) => xs.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })));
    void post(null);
  }

  async function more() {
    setBusy(true);
    try {
      const res = await fetch(`/api/notifications?limit=${PAGE}&offset=${items.length}`, { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as NotificationsPayload;
        setItems((xs) => [...xs, ...next.items.filter((n) => !xs.some((x) => x.id === n.id))]);
        setTotal(next.total);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-qcm-line p-0.5 dark:border-white/15" role="tablist">
          {(["all", "unread"] as const).map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-sm font-medium",
                filter === f ? "bg-qcm-blue text-white" : "text-qcm-muted hover:text-foreground dark:text-foreground/60"
              )}
            >
              {f === "all" ? <T>{"All"}</T> : <T>{`Unread${unread ? ` (${unread})` : ""}`}</T>}
            </button>
          ))}
        </div>
        {unread > 0 ? (
          <button type="button" onClick={readAll} className="inline-flex items-center gap-1.5 text-sm font-medium text-qcm-blue hover:underline" data-testid="page-read-all">
            <CheckCheck className="size-4" aria-hidden /> <T>Mark all as read</T>
          </button>
        ) : null}
      </div>

      {shown.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-qcm-line p-10 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-foreground/60">
          {filter === "unread" ? <T>{"No unread notifications."}</T> : <T>{"No notifications yet. Reminders and replies will show up here."}</T>}
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {shown.map((n) => (
            <li
              key={n.id}
              data-testid="notification"
              data-kind={n.kind}
              className={cn(
                "rounded-xl border bg-card p-4",
                n.read_at ? "border-qcm-line dark:border-white/10" : "border-qcm-blue/40 bg-qcm-tintbg/40 dark:bg-white/[0.04]"
              )}
            >
              <div className="flex items-start gap-3">
                <NotificationIcon kind={n.kind} />
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => open(n)} className="block w-full text-left">
                    <span className="flex items-start justify-between gap-2">
                      <span className="break-words text-sm font-semibold leading-snug text-foreground"><T>{n.title}</T></span>
                      {!n.read_at ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-qcm-blue" aria-label={tUi("Unread")} /> : null}
                    </span>
                    {n.kind !== "flag_reply" && n.body ? (
                      <span className="mt-0.5 block break-words text-sm text-qcm-muted dark:text-foreground/70"><T>{n.body}</T></span>
                    ) : null}
                  </button>
                  {n.kind === "flag_reply" ? (
                    <div onClick={() => markOne(n)}>
                      <FlagReplyCard n={n} />
                    </div>
                  ) : null}
                  <p className="mt-1.5 text-xs text-qcm-muted dark:text-foreground/50"><T>{timeAgo(n.created_at)}</T></p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {items.length < total ? (
        <div className="mt-5 text-center">
          <button type="button" onClick={more} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-qcm-line px-5 py-2 text-sm font-medium text-foreground hover:bg-black/5 disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null} <T>Show older</T>
          </button>
        </div>
      ) : null}
    </div>
  );
}
