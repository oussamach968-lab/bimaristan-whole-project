import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createServerClient } from "@supabase/ssr";

import type { Database } from "@/lib/supabase/types";
import { checkDevice, labelFromUserAgent } from "@/lib/devices";

/**
 * OAuth callback. Google → Supabase → here with a `code`. We exchange it for a
 * session and write the auth cookies ONTO the redirect response so the session
 * actually persists (writing to the cookies() store alone doesn't attach to a
 * separate redirect response — that caused the "bounces to landing" bug).
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  // Build the success response up front so Supabase can set cookies on it.
  const response = NextResponse.redirect(`${origin}${next}`);

  const supabase = createServerClient<Database>(url, anon, {
    cookies: {
      getAll() {
        return request.headers.get("cookie")
          ? parseCookies(request.headers.get("cookie")!)
          : [];
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  // Device limit for students (staff exempt).
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: appUser } = await supabase
      .from("users").select("role").eq("id", user.id).single<{ role: string }>();

    if ((appUser?.role ?? "student") === "student") {
      // Device id from cookie or fresh (written onto the response).
      const cookieMap = request.headers.get("cookie")
        ? parseCookies(request.headers.get("cookie")!)
        : [];
      let deviceId = cookieMap.find((c) => c.name === "bim_device")?.value;
      if (!deviceId) {
        deviceId = randomUUID();
        response.cookies.set("bim_device", deviceId, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: 60 * 60 * 24 * 365,
        });
      }
      const label = labelFromUserAgent(request.headers.get("user-agent") ?? "");
      const check = await checkDevice(user.id, deviceId, label);
      if (!check.allowed) {
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/login?error=devices`);
      }
    }
  }

  return response;
}

/** Minimal cookie-header parser → [{ name, value }]. */
function parseCookies(header: string): { name: string; value: string }[] {
  return header.split(";").map((pair) => {
    const idx = pair.indexOf("=");
    const name = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    return { name, value };
  });
}
