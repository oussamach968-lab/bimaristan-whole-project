"use client";

import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { useServerUser } from "@/components/dashboard/current-user-provider";
import { toSidebarUser, type SidebarUser } from "@/lib/sidebar-user";
import type { UserRole } from "@/lib/supabase/types";

export type { SidebarUser };

/**
 * Reads the signed-in user's name + role for the sidebar.
 * Falls back to a neutral placeholder while loading / when signed out.
 */
export function useCurrentUser(): SidebarUser {
  const fromServer = useServerUser();
  const [user, setUser] = useState<SidebarUser>({
    name: "Loading…",
    role: "",
    rawRole: null,
    avatarUrl: null,
  });

  useEffect(() => {
    if (fromServer) return; // already known from the server: nothing to fetch
    const supabase = createClient();
    let active = true;

    (async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!authUser || !active) return;

      const { data } = await supabase
        .from("users")
        .select("full_name, role, avatar_url")
        .eq("id", authUser.id)
        .single<{ full_name: string | null; role: UserRole; avatar_url: string | null }>();

      if (!active) return;
      setUser(toSidebarUser({ ...(data ?? {}), email: authUser.email }));
    })();

    return () => {
      active = false;
    };
  }, [fromServer]);

  return fromServer ?? user;
}
