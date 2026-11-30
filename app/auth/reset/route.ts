import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

import type { Database } from "@/lib/supabase/types";

/**
 * Landing point of the password-reset email. Exchanges the one-time `code` for a
 * short recovery session, then sends the student to the "choose a new password"
 * page. The destination is fixed (no `next` parameter), so it cannot be used to
 * redirect anywhere else. The session is closed again once the password is saved.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const fail = () => NextResponse.redirect(`${origin}/forgot-password?error=expired`);
  if (!code) return fail();

  const response = NextResponse.redirect(`${origin}/reset-password`);
  const cookieHeader = request.headers.get("cookie") ?? "";
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieHeader
            ? cookieHeader.split(";").map((pair) => {
                const i = pair.indexOf("=");
                return { name: pair.slice(0, i).trim(), value: pair.slice(i + 1).trim() };
              })
            : [];
        },
        setAll(list) {
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail();
  return response;
}
