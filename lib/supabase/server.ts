import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

import type { Database } from "@/lib/supabase/types";

/**
 * Supabase client for Server Components, Route Handlers, and Server Actions.
 * Reads/writes the auth session from cookies. Still anon-key + RLS.
 *
 * In a Server Component the cookie `set` is a no-op (can't mutate response
 * headers there); the middleware refreshes the session instead.
 */
export async function createClient() {
  const cookieStore = await cookies();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || url.includes("placeholder")) {
    throw new Error(
      "Supabase env not configured: .env.local is missing real NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY (looks like placeholder values)."
    );
  }

  return createServerClient<Database>(
    url,
    anon,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component — safe to ignore; middleware
            // is responsible for refreshing the session cookie.
          }
        },
      },
    }
  );
}

/**
 * Service-role client — SERVER ONLY, bypasses RLS. Use exclusively in trusted
 * server code (admin user creation, money-writing Edge Functions). NEVER import
 * this into a Client Component.
 */
export function createAdminClient() {
  const { createClient: createSupabaseClient } =
    require("@supabase/supabase-js") as typeof import("@supabase/supabase-js");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || url.includes("placeholder") || serviceKey === "placeholder") {
    throw new Error(
      "Supabase service role not configured: .env.local is missing a real SUPABASE_SERVICE_ROLE_KEY (needed for admin/wallet actions)."
    );
  }

  return createSupabaseClient<Database>(
    url,
    serviceKey,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}
