import { getAppUser } from "@/lib/supabase/auth";
import { CurrentUserProvider } from "@/components/dashboard/current-user-provider";
import { toSidebarUser } from "@/lib/sidebar-user";

/**
 * The signed-in person is looked up once on the server (shared with the page
 * itself for this request) and passed to the sidebar, so their name, photo and
 * role show immediately instead of after two extra round trips from the browser.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getAppUser();
  return <CurrentUserProvider user={me ? toSidebarUser(me) : null}>{children}</CurrentUserProvider>;
}
