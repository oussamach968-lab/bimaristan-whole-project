import "server-only";

import { adminDb } from "@/lib/manual-payments";

/**
 * The public "What's new" page: one card per week with what changed on the site
 * (counted from the real tables), plus the posts the admin writes.
 */

export type WeekLine = { kind: "questions" | "fixes" | "ebooks" | "courses" | "packs"; count: number; detail: string[] };
export type Week = { start: string; lines: WeekLine[] };
export type Post = { id: string; title: string; body: string | null; publishedAt: string };

export const WEEKS = 8;
const DAY = 86_400_000;

/** Monday 00:00 (Algiers time, UTC+1) of the week containing this date, as an ISO date. */
export function weekStart(d: Date): string {
  const local = new Date(d.getTime() + 3_600_000);
  const dow = (local.getUTCDay() + 6) % 7;
  const monday = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - dow));
  return monday.toISOString().slice(0, 10);
}

export async function changelogWeeks(): Promise<Week[]> {
  const db = adminDb();
  const since = new Date(new Date(`${weekStart(new Date())}T00:00:00Z`).getTime() - (WEEKS - 1) * 7 * DAY - 3_600_000).toISOString();
  const [qs, fx, bk, cs, pk] = await Promise.all([
    db.from("qcm_questions").select("lesson_id, created_at").eq("is_active", true).gte("created_at", since).limit(50000),
    db.from("qcm_question_flags").select("question_id, resolved_at").eq("status", "resolved").gte("resolved_at", since).limit(20000),
    db.from("books").select("title, published_at").eq("status", "published").gte("published_at", since),
    db.from("courses").select("title, published_at").eq("status", "published").gte("published_at", since),
    db.from("book_packs").select("title, created_at").eq("is_active", true).gte("created_at", since),
  ]);
  const questions = (qs.data ?? []) as { lesson_id: string | null; created_at: string }[];
  const lids = Array.from(new Set(questions.map((q) => q.lesson_id).filter((x): x is string => !!x)));
  const lessonModule = new Map<string, string | null>();
  const moduleTitle = new Map<string, string>();
  for (let i = 0; i < lids.length; i += 300) {
    const { data } = await db.from("qcm_lessons").select("id, module_id").in("id", lids.slice(i, i + 300));
    for (const l of (data ?? []) as { id: string; module_id: string | null }[]) lessonModule.set(l.id, l.module_id);
  }
  const mids = Array.from(new Set(Array.from(lessonModule.values()).filter((x): x is string => !!x)));
  for (let i = 0; i < mids.length; i += 300) {
    const { data } = await db.from("qcm_modules").select("id, title").in("id", mids.slice(i, i + 300));
    for (const m of (data ?? []) as { id: string; title: string }[]) moduleTitle.set(m.id, m.title);
  }

  const weeks = new Map<string, WeekLine[]>();
  const add = (date: string | null, line: Omit<WeekLine, "count" | "detail">, item: string | null) => {
    if (!date) return;
    const w = weekStart(new Date(date));
    const list = weeks.get(w) ?? [];
    let l = list.find((x) => x.kind === line.kind);
    if (!l) {
      l = { kind: line.kind, count: 0, detail: [] };
      list.push(l);
    }
    l.count++;
    if (item) l.detail.push(item);
    weeks.set(w, list);
  };
  for (const q of questions) {
    const mid = q.lesson_id ? lessonModule.get(q.lesson_id) : null;
    add(q.created_at, { kind: "questions" }, mid ? moduleTitle.get(mid) ?? null : null);
  }
  const fixes = (fx.data ?? []) as { question_id: string; resolved_at: string }[];
  const seen = new Set<string>();
  for (const f of fixes) {
    const key = `${weekStart(new Date(f.resolved_at))}:${f.question_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    add(f.resolved_at, { kind: "fixes" }, null);
  }
  for (const b of (bk.data ?? []) as { title: string; published_at: string }[]) add(b.published_at, { kind: "ebooks" }, b.title);
  for (const c of (cs.data ?? []) as { title: string; published_at: string }[]) add(c.published_at, { kind: "courses" }, c.title);
  for (const p of (pk.data ?? []) as { title: string; created_at: string }[]) add(p.created_at, { kind: "packs" }, p.title);

  const order: WeekLine["kind"][] = ["questions", "fixes", "ebooks", "courses", "packs"];
  return Array.from(weeks.entries())
    .map(([start, lines]) => ({
      start,
      lines: lines
        .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
        .map((l) => {
          if (l.kind !== "questions") return l;
          // "+120 in Cardiology, +40 in Neurology…" (top 3 modules)
          const per = new Map<string, number>();
          for (const d of l.detail) per.set(d, (per.get(d) ?? 0) + 1);
          return { ...l, detail: Array.from(per.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m, n]) => `${m}|${n}`) };
        }),
    }))
    .sort((a, b) => (a.start < b.start ? 1 : -1));
}

export async function changelogPosts(limit = 30): Promise<Post[]> {
  const { data } = await adminDb().from("changelog_posts").select("id, title, body, published_at").lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }).limit(limit);
  return ((data ?? []) as { id: string; title: string; body: string | null; published_at: string }[]).map((p) => ({ id: p.id, title: p.title, body: p.body, publishedAt: p.published_at }));
}
