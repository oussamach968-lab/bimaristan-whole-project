/** What the notifications API returns (see supabase/migrations/0050_notifications.sql). */
export type NotificationItem = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  data: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
};

export type NotificationsPayload = {
  unread: number;
  total: number;
  items: NotificationItem[];
};

export const EMPTY_NOTIFICATIONS: NotificationsPayload = { unread: 0, total: 0, items: [] };

/** "just now", "5 min ago", "3 h ago", "2 d ago", then the date. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 14) return `${d} d ago`;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
