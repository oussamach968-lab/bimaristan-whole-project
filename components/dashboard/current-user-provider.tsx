"use client";

import { createContext, useContext } from "react";

import type { SidebarUser } from "@/lib/sidebar-user";

const Ctx = createContext<SidebarUser | null>(null);

/** Hands the signed-in user (already known on the server) to the sidebar, so it can draw instantly. */
export function CurrentUserProvider({ user, children }: { user: SidebarUser | null; children: React.ReactNode }) {
  return <Ctx.Provider value={user}>{children}</Ctx.Provider>;
}

export function useServerUser(): SidebarUser | null {
  return useContext(Ctx);
}
