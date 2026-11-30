import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/leaderboard-types";

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
};

export const NO_STORE = { "Cache-Control": "no-store" };

/** Shared by the three exam API routes: parse a small JSON body safely. */
export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  const type = req.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) return null;
  try {
    const body = (await req.json()) as unknown;
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function bad(message = "Bad request", status = 400) {
  return NextResponse.json({ status: "error", message }, { status, headers: NO_STORE });
}

/**
 * Calls an exam database function with the student's own session. The database
 * binds everything to the logged-in user, so there is no user id to forge.
 */
export async function callExamRpc(fn: string, args: Record<string, unknown>) {
  try {
    const supabase = (await createClient()) as unknown as RpcClient;
    const { data, error } = await supabase.rpc(fn, args);
    if (error) {
      console.error(`[exam-api] ${fn} failed:`, error.message);
      return NextResponse.json({ status: "error" }, { status: 502, headers: NO_STORE });
    }
    const body = (data ?? {}) as Record<string, unknown>;
    if (body.status === "unauthenticated") {
      return NextResponse.json({ status: "unauthenticated" }, { status: 401, headers: NO_STORE });
    }
    return NextResponse.json(body, { headers: NO_STORE });
  } catch (e) {
    console.error(`[exam-api] ${fn} error:`, e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ status: "error" }, { status: 502, headers: NO_STORE });
  }
}

export { isUuid };
