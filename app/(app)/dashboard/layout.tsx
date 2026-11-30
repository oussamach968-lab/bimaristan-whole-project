import { redirect } from "next/navigation";

import { getAppUser } from "@/lib/supabase/auth";
import { getAcademicStatus } from "@/lib/academic-loader";
import { AvatarWelcome } from "@/components/avatars/avatar-welcome";

/**
 * Server-side gate for every /dashboard page: a STUDENT who has not completed
 * their academic profile is sent to /onboarding. Staff roles are never gated.
 *
 * Safety: if the profile status cannot be read for any reason (for example the
 * database migration has not been applied yet), this FAILS OPEN — students are
 * let through rather than locked out of the whole app.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const me = await getAppUser();
  if (me && me.role === "student") {
    const status = await getAcademicStatus(me.id);
    if (status.state === "incomplete") redirect("/onboarding");
    // First time in the app without a picture: let the student choose an avatar.
    const hasAvatar = !!(me as unknown as { avatar_url?: string | null }).avatar_url;
    if (!hasAvatar) {
      return (
        <>
          {children}
          <AvatarWelcome name={me.full_name ?? ""} />
        </>
      );
    }
  }
  return <>{children}</>;
}
