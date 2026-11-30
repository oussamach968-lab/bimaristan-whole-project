import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { SessionRunner } from "@/components/dashboard/qcm/session-runner";
import { requireUser } from "@/lib/supabase/auth";
import { getActiveModules, loadSession } from "@/lib/qcm-loader";
import { loadSessionFromLessons, getScopeForLessons } from "@/lib/qcm-wizard-loader";
import { isFilterActive, parseSessionFilter } from "@/lib/qcm-session-filter";
import {
  hasAnyActiveSubscription,
  hasActiveSubscriptionFor,
} from "@/lib/subscription-loader";
import { bookmarkIds } from "@/lib/bookmarks";
import { accessibleQuestions, getDraft, getRevisionQueue, loadSessionFromQuestionIds } from "@/lib/qcm-revision";
import { adminDb } from "@/lib/manual-payments";

import { T } from "@/components/i18n/lang-provider";
/** "Valvulopathies" / "Valvulopathies + 2 more" for the Resume card. */
async function lessonsTitle(lessonIds: string[]): Promise<string> {
  try {
    const { data } = await adminDb().from("qcm_lessons").select("title").in("id", lessonIds.slice(0, 50));
    const titles = ((data ?? []) as { title: string }[]).map((l) => l.title).filter(Boolean);
    if (titles.length === 0) return "Practice session";
    return titles.length === 1 ? titles[0] : `${titles[0]} + ${titles.length - 1} more`;
  } catch {
    return "Practice session";
  }
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <DashboardShell title="QCM" subtitle="Session">
      <div className="mx-auto max-w-xl rounded-xl border border-qcm-line bg-card p-8 text-center dark:border-white/10" data-testid="session-notice">
        <p className="font-semibold text-foreground"><T>{title}</T></p>
        <div className="mt-2 text-sm text-qcm-muted dark:text-muted-foreground">{children}</div>
        <Link href="/dashboard" className="mt-4 inline-block text-qcm-blue hover:underline">
          <T>← Back to dashboard</T>
        </Link>
      </div>
    </DashboardShell>
  );
}

export const metadata: Metadata = {
  title: "QCM Session — Bimaristan",
};

/** Real QCM session.
 *  ?lessons=id,id  → load only those lessons' questions (from the wizard).
 *  ?module=<id>    → load a whole module.
 *  Starting a session requires an active subscription. */
export default async function SessionPage({
  searchParams,
}: {
  searchParams: Promise<{ module?: string; lessons?: string; mode?: string; order?: string; lang?: string; years?: string; stype?: string; revision?: string; resume?: string; bookmarks?: string; module_bm?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const { module: moduleParam, lessons: lessonsParam, mode: modeParam, order: orderParam, lang: langParam, years: yearsParam, stype: stypeParam } = sp;
  const query = new URLSearchParams(
    Object.entries(sp).filter(([k, v]) => typeof v === "string" && k !== "resume") as [string, string][]
  ).toString();

  const filter = parseSessionFilter(yearsParam, stypeParam);
  const sessionMode = modeParam === "basic" ? "basic" : "exam";
  const sessionOrder = orderParam === "random" ? "random" : "regular";
  const sessionLang = (langParam === "en" ? "en" : langParam === "fr" ? "fr" : "auto") as "auto" | "fr" | "en";

  // Staff who manage QCM content get full access without a subscription.
  const staffAccess =
    user.role === "super_admin" || user.role === "admin" || user.role === "mod";

  // Subscription gate — block STARTING a session (browsing QCM stays open).
  const subscribed = staffAccess || (await hasAnyActiveSubscription(user.id));
  if (!subscribed) {
    return (
      <DashboardShell title="QCM" subtitle="Session">
        <div className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-card p-8 text-center dark:border-white/10">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-qcm-blue/10 text-qcm-blue">
            <Lock className="size-7" aria-hidden />
          </div>
          <h2 className="mt-5 text-xl font-semibold text-foreground">
            <T>Subscribe to start QCM sessions</T>
          </h2>
          <p className="mt-2 text-qcm-muted dark:text-foreground/70">
            <T>Practising with the question bank requires an active subscription.</T>
          </p>
          <Link
            href="/dashboard/subscribe"
            className="mt-6 inline-block rounded-lg bg-qcm-blue px-6 py-3 text-sm font-medium text-white hover:bg-qcm-blue/90"
          >
            <T>View subscription plans</T>
          </Link>
        </div>
      </DashboardShell>
    );
  }

  // Path R — continue the saved unfinished session.
  if (sp.resume) {
    const saved = await getDraft(user.id);
    if (!saved) {
      return <Notice title="Nothing to resume"><T>Your last session was already finished or discarded.</T></Notice>;
    }
    const ids = await accessibleQuestions(saved.questionIds);
    const resumed = await loadSessionFromQuestionIds(ids, saved.title);
    if (!resumed) {
      return <Notice title="This session can't be resumed"><T>Its questions are no longer in your subscription.</T></Notice>;
    }
    return (
      <DashboardShell title={saved.title} subtitle="Resumed session" compact>
        <SessionRunner
          session={resumed}
          mode={saved.mode}
          order="regular"
          lang={sessionLang}
          draft={{ title: saved.title, query: saved.query }}
          resume={saved.state}
        />
      </DashboardShell>
    );
  }

  // Path K — my bookmarked questions (optionally one module).
  if (sp.bookmarks) {
    const mod = sp.module_bm && /^[0-9a-f-]{36}$/i.test(sp.module_bm) ? sp.module_bm : null;
    const ids = await accessibleQuestions((await bookmarkIds(user.id, mod)).slice(0, 200));
    const bm = await loadSessionFromQuestionIds(ids, "My bookmarks");
    if (!bm) {
      return <Notice title="No bookmarks to practise"><T>Bookmark questions during a session, then practise them here.</T></Notice>;
    }
    return (
      <DashboardShell title="My bookmarks" subtitle={`${bm.questions.length} question${bm.questions.length === 1 ? "" : "s"}`} compact>
        <SessionRunner
          session={bm}
          mode={modeParam === "exam" ? "exam" : "basic"}
          order={sessionOrder}
          lang={sessionLang}
          draft={{ title: "My bookmarks", query }}
        />
      </DashboardShell>
    );
  }

  // Path S — smart revision: the questions due today.
  if (sp.revision) {
    const queue = await getRevisionQueue(50);
    if (queue.ids.length === 0) {
      return (
        <Notice title="Nothing to revise right now">
          {queue.nextDue
            ? `Your next revision questions come back on ${new Date(queue.nextDue).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Algiers" })}.`
            : <T>{"Questions you get wrong will come back here to be revised."}</T>}
        </Notice>
      );
    }
    const rev = await loadSessionFromQuestionIds(queue.ids, "Smart revision");
    if (!rev) return <Notice title="Nothing to revise right now"><T>Come back later.</T></Notice>;
    return (
      <DashboardShell title="Smart revision" subtitle={`${rev.questions.length} question${rev.questions.length === 1 ? "" : "s"} due`} compact>
        <SessionRunner
          session={rev}
          mode={modeParam === "exam" ? "exam" : "basic"}
          order="regular"
          lang={sessionLang}
          draft={{ title: "Smart revision", query }}
        />
      </DashboardShell>
    );
  }

  // Path A — came from the wizard with specific lessons checked.
  if (lessonsParam) {
    const lessonIds = lessonsParam.split(",").filter(Boolean);

    // Scoped gate: confirm the user is subscribed to the faculty+year these
    // lessons belong to. This blocks crafted URLs into unsubscribed content.
    // Check access and load the questions at the same time; the questions are only
    // used if access is allowed.
    const [allowed, loadedSession] = await Promise.all([
      (async () => {
        if (staffAccess) return true;
        const scope = await getScopeForLessons(lessonIds);
        return scope ? hasActiveSubscriptionFor(user.id, scope.facultyId, scope.yearId) : false;
      })(),
      loadSessionFromLessons(lessonIds, filter),
    ]);
    if (!allowed) {
      return (
        <DashboardShell title="QCM" subtitle="Session">
          <div className="mx-auto max-w-md rounded-2xl border border-qcm-line bg-card p-8 text-center dark:border-white/10">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-qcm-blue/10 text-qcm-blue">
              <Lock className="size-7" aria-hidden />
            </div>
            <h2 className="mt-5 text-xl font-semibold text-foreground">
              <T>This content isn&apos;t in your subscription</T>
            </h2>
            <p className="mt-2 text-qcm-muted dark:text-foreground/70">
              <T>Your active subscription doesn&apos;t cover this faculty &amp; year.</T>
            </p>
            <Link
              href="/dashboard/subscribe"
              className="mt-6 inline-block rounded-lg bg-qcm-blue px-6 py-3 text-sm font-medium text-white hover:bg-qcm-blue/90"
            >
              <T>View subscription plans</T>
            </Link>
          </div>
        </DashboardShell>
      );
    }

    if (!loadedSession || loadedSession.questions.length === 0) {
      return (
        <DashboardShell title="QCM" subtitle="Session">
          <div className="mx-auto max-w-xl rounded-xl border border-qcm-line bg-card p-8 text-center dark:border-white/10">
            <p className="text-foreground">
              {isFilterActive(filter)
                ? <T>{"No questions match the exam years and session you picked for these lessons."}</T>
                : <T>{"The lessons you picked don't have any questions yet."}</T>}
            </p>
            <Link href="/dashboard/qcm/new" className="mt-4 inline-block text-qcm-blue hover:underline">
              <T>← Back to New Session</T>
            </Link>
          </div>
        </DashboardShell>
      );
    }
    return (
      <DashboardShell title="Practice Session" subtitle="Session" compact>
        <SessionRunner
          mode={sessionMode}
          order={sessionOrder}
          lang={sessionLang}
          session={loadedSession}
          draft={{ title: await lessonsTitle(lessonIds), query }}
        />
      </DashboardShell>
    );
  }

  // Path B — module-based (or first active module if none specified).
  let moduleId = moduleParam;
  if (!moduleId) {
    const modules = await getActiveModules();
    if (modules.length === 0) {
      return (
        <DashboardShell title="QCM" subtitle="Session">
          <div className="mx-auto max-w-xl rounded-xl border border-qcm-line bg-card p-8 text-center dark:border-white/10">
            <p className="text-foreground"><T>No active question banks yet.</T></p>
            <Link href="/dashboard" className="mt-4 inline-block text-qcm-blue hover:underline">
              <T>← Back to dashboard</T>
            </Link>
          </div>
        </DashboardShell>
      );
    }
    moduleId = modules[0].id;
  }

  const session = await loadSession(moduleId);
  if (!session || session.questions.length === 0) {
    return (
      <DashboardShell title="QCM" subtitle="Session">
        <div className="mx-auto max-w-xl rounded-xl border border-qcm-line bg-card p-8 text-center dark:border-white/10">
          <p className="text-foreground"><T>This module has no questions yet.</T></p>
          <Link href="/dashboard" className="mt-4 inline-block text-qcm-blue hover:underline">
            <T>← Back to dashboard</T>
          </Link>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title={session.moduleTitle} subtitle="Session" compact>
      <SessionRunner session={session} mode={sessionMode} order={sessionOrder} lang={sessionLang} draft={{ title: session.moduleTitle, query }} />
    </DashboardShell>
  );
}
