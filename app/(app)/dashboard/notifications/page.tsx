import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { NotificationsList } from "@/components/notifications/notifications-list";
import { EMPTY_NOTIFICATIONS, type NotificationsPayload } from "@/lib/notification-types";
import { requireUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications — Bimaristan" };
export const dynamic = "force-dynamic";

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export default async function NotificationsPage() {
  await requireUser();
  const db = (await createClient()) as unknown as { rpc: Rpc };
  await db.rpc("sync_my_notifications", { p_force: false });
  const { data } = await db.rpc("my_notifications", { p_limit: 20, p_offset: 0, p_unread_only: false });
  const initial = (data as NotificationsPayload | null) ?? EMPTY_NOTIFICATIONS;

  return (
    <DashboardShell title="Notifications" subtitle="Reminders and replies">
      <NotificationsList initial={initial} />
    </DashboardShell>
  );
}
