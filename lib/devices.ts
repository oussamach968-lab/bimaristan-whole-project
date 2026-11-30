import { cookies, headers } from "next/headers";
import { randomUUID } from "crypto";

import { createAdminClient } from "@/lib/supabase/server";

const DEVICE_COOKIE = "bim_device";
const DEVICE_LIMIT = 2;

/** Read the browser's device id from its cookie, or create + set one. */
export async function getOrCreateDeviceId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(DEVICE_COOKIE)?.value;
  if (existing) return existing;

  const id = randomUUID();
  jar.set(DEVICE_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
  });
  return id;
}

/** Friendly label from the User-Agent (e.g. "Chrome on Windows"). */
async function deviceLabel(): Promise<string> {
  const ua = (await headers()).get("user-agent") ?? "";
  const browser =
    /Edg/i.test(ua) ? "Edge" :
    /OPR|Opera/i.test(ua) ? "Opera" :
    /Chrome/i.test(ua) ? "Chrome" :
    /Firefox/i.test(ua) ? "Firefox" :
    /Safari/i.test(ua) ? "Safari" : "Browser";
  const os =
    /Windows/i.test(ua) ? "Windows" :
    /Android/i.test(ua) ? "Android" :
    /iPhone|iPad|iOS/i.test(ua) ? "iOS" :
    /Mac OS/i.test(ua) ? "Mac" :
    /Linux/i.test(ua) ? "Linux" : "device";
  return `${browser} on ${os}`;
}

export type DeviceCheck = { allowed: true } | { allowed: false; reason: string };

/**
 * Core device check/registration given an explicit deviceId + label.
 * Cookie-free so it works from both server actions and route handlers.
 */
export async function checkDevice(
  userId: string,
  deviceId: string,
  label: string
): Promise<DeviceCheck> {
  const admin = createAdminClient();

  // Already a known device? Update last seen and allow.
  const { data: known } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { maybeSingle: <T>() => Promise<{ data: T | null }> } } } };
  })
    .from("user_devices").select("id")
    .eq("user_id", userId).eq("device_id", deviceId).maybeSingle<{ id: string }>();

  if (known) {
    await (admin as unknown as {
      from: (t: string) => { update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: unknown }> } };
    })
      .from("user_devices").update({ last_seen_at: new Date().toISOString() }).eq("id", known.id);
    return { allowed: true };
  }

  // New device — is there room?
  const { count } = await (admin as unknown as {
    from: (t: string) => { select: (c: string, o: { count: string; head: boolean }) => { eq: (k: string, v: string) => Promise<{ count: number | null }> } };
  })
    .from("user_devices").select("id", { count: "exact", head: true }).eq("user_id", userId);

  if ((count ?? 0) >= DEVICE_LIMIT) {
    return {
      allowed: false,
      reason:
        "You're already signed in on 2 devices. Log out on another device, or contact support to free a slot.",
    };
  }

  await (admin as unknown as {
    from: (t: string) => { insert: (v: Record<string, unknown>) => Promise<{ error: unknown }> };
  })
    .from("user_devices")
    .insert({ user_id: userId, device_id: deviceId, label });

  return { allowed: true };
}

/**
 * Register this browser as a device for the user, or block if the 2-device
 * limit is reached. Call ONLY for students (staff are exempt). Uses cookies()
 * (works in server actions).
 */
export async function enforceDeviceLimit(userId: string): Promise<DeviceCheck> {
  const deviceId = await getOrCreateDeviceId();
  return checkDevice(userId, deviceId, await deviceLabel());
}

/** Friendly label from a raw User-Agent string. */
export function labelFromUserAgent(ua: string): string {
  const browser =
    /Edg/i.test(ua) ? "Edge" :
    /OPR|Opera/i.test(ua) ? "Opera" :
    /Chrome/i.test(ua) ? "Chrome" :
    /Firefox/i.test(ua) ? "Firefox" :
    /Safari/i.test(ua) ? "Safari" : "Browser";
  const os =
    /Windows/i.test(ua) ? "Windows" :
    /Android/i.test(ua) ? "Android" :
    /iPhone|iPad|iOS/i.test(ua) ? "iOS" :
    /Mac OS/i.test(ua) ? "Mac" :
    /Linux/i.test(ua) ? "Linux" : "device";
  return `${browser} on ${os}`;
}

export type DeviceRow = {
  id: string;
  label: string;
  lastSeenAt: string;
  createdAt: string;
};

/** List a user's registered devices (for the admin view). */
export async function listUserDevices(userId: string): Promise<DeviceRow[]> {
  const admin = createAdminClient();
  const { data } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { order: (c: string, o: { ascending: boolean }) => Promise<{ data: unknown }> } } };
  })
    .from("user_devices").select("id, label, last_seen_at, created_at")
    .eq("user_id", userId).order("last_seen_at", { ascending: false });

  return ((data ?? []) as { id: string; label: string | null; last_seen_at: string; created_at: string }[]).map((d) => ({
    id: d.id,
    label: d.label ?? "Unknown device",
    lastSeenAt: d.last_seen_at,
    createdAt: d.created_at,
  }));
}
