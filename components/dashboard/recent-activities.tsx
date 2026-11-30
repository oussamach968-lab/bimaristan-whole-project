"use client";

import Image from "next/image";
import { Eye } from "lucide-react";

import { assets } from "@/lib/assets";
import type { Activity } from "@/lib/dashboard-widgets-loader";

import { T, useT } from "@/components/i18n/lang-provider";
/**
 * Figma node 46:213 — "Recent activities" card with "View all" link and a
 * divided list: each row has a thumbnail (or a blue "viewed" eye chip),
 * title, meta line and a relative timestamp.
 */
export function RecentActivities({ items }: { items: Activity[] }) {
  const tUi = useT();
  const recentActivities = items;
  return (
    <section
      aria-label={tUi("Recent activities")}
      className="hairline flex h-full flex-col rounded-card border bg-card p-5 shadow-card"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-medium text-ink dark:text-foreground">
          <T>Recent activities</T>
        </h3>
        <button
          type="button"
          className="text-base font-medium text-primary hover:underline"
        >
          <T>View all</T>
        </button>
      </div>

      <ul className="mt-4 flex flex-col">
        {recentActivities.length === 0 && (
          <li className="py-8 text-center text-sm text-qcm-muted dark:text-foreground/60">
            <T>No activity yet — finish a QCM session to see it here.</T>
          </li>
        )}
        {recentActivities.map((a, i) => (
          <li
            key={a.id}
            className={`flex items-center gap-4 py-4 ${
              i < recentActivities.length - 1
                ? "border-b border-black/10 dark:border-white/10"
                : ""
            }`}
          >
            {a.kind === "video" ? (
              <span className="flex size-[61px] shrink-0 items-center justify-center rounded-card bg-chip">
                <Eye
                  className="size-6 text-primary"
                  strokeWidth={1.75}
                  aria-hidden
                />
              </span>
            ) : (
              <Image
                src={assets.activityThumb}
                alt=""
                width={61}
                height={61}
                className="hairline size-[61px] shrink-0 rounded-card border object-cover"
              />
            )}

            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium text-ink dark:text-foreground">
                <T>{a.title}</T>
              </p>
              <p className="mt-1 text-[15px] text-ink/90 dark:text-foreground/80">
                <T>{a.meta}</T>
              </p>
            </div>

            <span className="shrink-0 self-start text-[13px] font-light text-black/70 dark:text-foreground/60">
              <T>{a.time}</T>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
