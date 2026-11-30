import "server-only";
import { NextResponse, type NextRequest } from "next/server";

import { getAppUser } from "@/lib/supabase/auth";
import { UUID_RE, adminDb } from "@/lib/manual-payments";
import type { AppUser } from "@/lib/supabase/types";

/**
 * Highlights, notes, underlines and pen drawings on a PDF (lesson file or ebook chapter).
 * Private: each student only ever sees and changes his own.
 */

const COLS = "id, page, kind, x, y, w, h, color, text, points, created_at";
const COLORS = ["yellow", "green", "pink", "blue", "red", "black"];
const KINDS = ["highlight", "note", "underline", "pen", "marker"];

type Place = {
  table: string;
  fk: string;
  /** May this person read the document? */
  canRead: (me: AppUser, docId: string) => Promise<boolean>;
};

const frac = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, Math.round(n * 10000) / 10000)) : 0;
};

async function allowed(place: Place, docId: string) {
  const me = await getAppUser();
  if (!me) return { me: null, status: 401 };
  if (!UUID_RE.test(docId)) return { me: null, status: 404 };
  if (!(await place.canRead(me, docId))) return { me: null, status: 403 };
  return { me, status: 200 };
}

/** A pen stroke: up to 1500 points, each [x, y] between 0 and 1. */
function cleanPoints(raw: unknown): number[][] | null {
  if (!Array.isArray(raw)) return null;
  const pts = raw
    .slice(0, 1500)
    .filter((p) => Array.isArray(p) && p.length >= 2)
    .map((p) => [frac((p as unknown[])[0]), frac((p as unknown[])[1])]);
  return pts.length >= 2 ? pts : null;
}

export function annotationHandlers(place: Place) {
  type Ctx = { params: Promise<Record<string, string>> };
  const idOf = async (ctx: Ctx) => Object.values(await ctx.params)[0] ?? "";

  async function GET(_req: NextRequest, ctx: Ctx) {
    const docId = await idOf(ctx);
    const a = await allowed(place, docId);
    if (!a.me) return NextResponse.json({ items: [] }, { status: a.status });
    const { data } = await adminDb().from(place.table).select(COLS).eq(place.fk, docId).eq("user_id", a.me.id).order("created_at", { ascending: true });
    return NextResponse.json({ items: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
  }

  async function POST(req: NextRequest, ctx: Ctx) {
    const docId = await idOf(ctx);
    const a = await allowed(place, docId);
    if (!a.me) return NextResponse.json({ ok: false }, { status: a.status });
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const kind = KINDS.includes(String(b.kind)) ? String(b.kind) : "highlight";
    const page = Math.round(Number(b.page));
    if (!(page >= 1 && page <= 5000)) return NextResponse.json({ ok: false, error: "Bad page." }, { status: 400 });
    // a note, or a note attached to a highlight / underline / marker
    const text = kind === "pen" ? null : String(b.text ?? "").trim().slice(0, 2000) || null;
    if (kind === "note" && !text) return NextResponse.json({ ok: false, error: "Write the note." }, { status: 400 });
    let points: number[][] | null = null;
    let x = frac(b.x), y = frac(b.y), w = kind === "note" ? 0 : frac(b.w), h = kind === "note" ? 0 : frac(b.h);
    if (kind === "pen" || kind === "marker") {
      points = cleanPoints(b.points);
      if (!points) return NextResponse.json({ ok: false, error: "Too short." }, { status: 400 });
      const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
      x = Math.min(...xs); y = Math.min(...ys); w = frac(Math.max(...xs) - x); h = frac(Math.max(...ys) - y);
    } else if ((kind === "highlight" || kind === "underline") && (w < 0.005 || h < 0.002)) {
      return NextResponse.json({ ok: false, error: "Too small." }, { status: 400 });
    }
    const db = adminDb();
    const { count } = await db.from(place.table).select("id", { count: "exact", head: true }).eq(place.fk, docId).eq("user_id", a.me.id);
    if ((count ?? 0) >= 3000) return NextResponse.json({ ok: false, error: "Too many notes on this file." }, { status: 400 });
    const { data, error } = await db
      .from(place.table)
      .insert({
        [place.fk]: docId,
        user_id: a.me.id,
        page,
        kind,
        x,
        y,
        w,
        h,
        color: COLORS.includes(String(b.color)) ? String(b.color) : "yellow",
        text,
        points,
      })
      .select(COLS)
      .single();
    if (error || !data) return NextResponse.json({ ok: false, error: "Could not save." }, { status: 500 });
    return NextResponse.json({ ok: true, item: data });
  }

  async function PATCH(req: NextRequest, ctx: Ctx) {
    const docId = await idOf(ctx);
    const a = await allowed(place, docId);
    if (!a.me) return NextResponse.json({ ok: false }, { status: a.status });
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!UUID_RE.test(id)) return NextResponse.json({ ok: false }, { status: 400 });
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const text = String(b.text ?? "").trim().slice(0, 2000) || null;
    // a stand-alone note can't be empty; a highlight's note can be removed
    const { data: cur } = await adminDb().from(place.table).select("kind").eq("id", id).eq("user_id", a.me.id).eq(place.fk, docId).maybeSingle();
    const kind = (cur as { kind: string } | null)?.kind;
    if (!kind) return NextResponse.json({ ok: false }, { status: 404 });
    if (!text && kind === "note") return NextResponse.json({ ok: false, error: "Write the note." }, { status: 400 });
    await adminDb().from(place.table).update({ text, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", a.me.id).eq(place.fk, docId);
    return NextResponse.json({ ok: true });
  }

  async function DELETE(req: NextRequest, ctx: Ctx) {
    const docId = await idOf(ctx);
    const a = await allowed(place, docId);
    if (!a.me) return NextResponse.json({ ok: false }, { status: a.status });
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!UUID_RE.test(id)) return NextResponse.json({ ok: false }, { status: 400 });
    await adminDb().from(place.table).delete().eq("id", id).eq("user_id", a.me.id).eq(place.fk, docId);
    return NextResponse.json({ ok: true });
  }

  return { GET, POST, PATCH, DELETE };
}
