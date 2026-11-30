import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";
import { AcademicSettingsSection } from "@/components/academic/academic-settings-section";
import { getAcademicStatus, getActiveCatalog } from "@/lib/academic-loader";
import { SettingsForm } from "./settings-form";
import { InstallCard } from "@/components/pwa/install-card";
import { LanguageCard } from "@/components/i18n/language-card";

export const metadata: Metadata = { title: "Settings — Bimaristan" };

export default async function SettingsPage() {
  const me = await requireUser();
  const avatarUrl = (me as unknown as { avatar_url?: string | null }).avatar_url ?? "";

  // Academic information is for student accounts only. If the status can't be
  // read (migration not applied), the section is simply hidden.
  const academic =
    me.role === "student"
      ? await getAcademicStatus(me.id).then(async (status) =>
          status.state === "complete"
            ? { catalog: await getActiveCatalog(), summary: status.summary }
            : null
        )
      : null;

  return (
    <DashboardShell title="Settings" subtitle="Manage your account">
      <SettingsForm
        initialName={me.full_name ?? ""}
        initialAvatar={avatarUrl}
        email={me.email}
        role={me.role}
      />
      <div className="mt-8 max-w-2xl">
        <LanguageCard />
      </div>
      <div className="mt-8 max-w-2xl">
        <InstallCard />
      </div>
      {academic && (
        <div className="mt-8 max-w-2xl">
          <AcademicSettingsSection catalog={academic.catalog} summary={academic.summary} />
        </div>
      )}
    </DashboardShell>
  );
}
