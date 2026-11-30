import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { EMPTY_NOTIFICATIONS, type NotificationsPayload } from "@/lib/notification-types";

export const dynamic = "force-dynamic";

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const noStore = { headers: { "Cache-Control": "no-store" } };

/**
 * GET /api/notifications?limit=8&offset=0&unread=1&sync=1
 * Works out anything new for the signed-in person (at most once every 3
 * minutes) and returns their notifications. Signed out: an empty list.
 */
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const rpc = (supabase as unknown as { rpc: Rpc }).rpc.bind(supabase);
  const sp = req.nextUrl.searchParams;
  const limit = Math.max(1, Math.min(50, Math.floor(Number(sp.get("limit"))) || 10));
  const offset = Math.max(0, Math.min(5000, Math.floor(Number(sp.get("offset"))) || 0));

  if (sp.get("sync") === "1") {
    await rpc("sync_my_notifications", { p_force: false });
  }
  const { data, error } = await rpc("my_notifications", {
    p_limit: limit,
    p_offset: offset,
    p_unread_only: sp.get("unread") === "1",
  });
  if (error || !data) return NextResponse.json(EMPTY_NOTIFICATIONS, noStore);
  return NextResponse.json(data as NotificationsPayload, noStore);
}

/** POST { ids?: string[] } — mark those (or, without ids, all) as read. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { ids?: unknown };
  let ids: string[] | null = null;
  if (Array.isArray(body.ids)) {
    ids = body.ids.filter((x): x is string => typeof x === "string" && UUID.test(x)).slice(0, 100);
    if (ids.length === 0) return NextResponse.json({ unread: null }, noStore);
  }
  const supabase = await createClient();
  const { data } = await (supabase as unknown as { rpc: Rpc }).rpc("notifications_mark_read", { p_ids: ids });
  return NextResponse.json({ unread: typeof data === "number" ? data : null }, noStore);
}
