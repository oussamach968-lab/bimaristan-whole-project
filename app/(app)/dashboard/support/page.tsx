import type { Metadata } from "next";
import { ExternalLink, Megaphone, Send, UserRound } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireUser } from "@/lib/supabase/auth";

import { T } from "@/components/i18n/lang-provider";
export const metadata: Metadata = { title: "Support — Bimaristan" };

const CONTACTS = [
  {
    id: "channel",
    icon: Megaphone,
    title: "Bimaristan platform channel",
    label: "Main channel",
    handle: "t.me/bimaristanplatform",
    href: "https://t.me/bimaristanplatform",
    text: "News, updates and announcements from the platform. Join to stay informed.",
    cta: "Open channel",
  },
  {
    id: "owner",
    icon: UserRound,
    title: "Owner Telegram account",
    label: "Direct contact",
    handle: "@ibnmeriem",
    href: "https://t.me/ibnmeriem",
    text: "Need help with your account, a payment or a subscription? Message the owner directly.",
    cta: "Message on Telegram",
  },
] as const;

export default async function SupportPage() {
  await requireUser();
  return (
    <DashboardShell title="Support">
      <div className="mx-auto max-w-4xl font-inter">
        <h2 className="text-2xl font-semibold text-ink dark:text-foreground"><T>How can we help?</T></h2>
        <p className="mt-2 max-w-2xl text-base text-ink/70 dark:text-foreground/70">
          <T>Reach the Bimaristan team on Telegram. When you write about a problem, include your account email and a short
          description (or a screenshot) so we can help faster.</T>
        </p>

        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          {CONTACTS.map((c) => (
            <article
              key={c.id}
              data-testid={`support-${c.id}`}
              className="hairline flex flex-col rounded-card border bg-card p-6"
            >
              <span className="flex size-12 items-center justify-center rounded-full bg-[#229ED9]/10 text-[#229ED9]">
                <c.icon className="size-6" strokeWidth={1.75} aria-hidden />
              </span>
              <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink/60 dark:text-foreground/60"><T>{c.label}</T></p>
              <h3 className="mt-1 text-xl font-semibold text-ink dark:text-foreground"><T>{c.title}</T></h3>
              <p className="mt-2 flex-1 text-sm text-ink/70 dark:text-foreground/70"><T>{c.text}</T></p>
              <p className="mt-4 inline-flex items-center gap-2 break-all text-sm font-medium text-ink dark:text-foreground">
                <Send className="size-4 shrink-0 text-[#229ED9]" aria-hidden />
                <T>{c.handle}</T>
              </p>
              <a
                href={c.href}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1c8bc0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <T>{c.cta}</T>
                <ExternalLink className="size-4" aria-hidden />
              </a>
            </article>
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}
