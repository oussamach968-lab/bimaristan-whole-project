import { createClient, createAdminClient } from "@/lib/supabase/server";
import { formatDZD } from "@/lib/pricing";

export type PackCourse = { id: string; title: string; slug: string | null };

export type Pack = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  priceLabel: string;
  thumbnailUrl: string | null;
  courseCount: number;
  courses: PackCourse[];
};

function mapCourses(items: unknown): PackCourse[] {
  return ((items ?? []) as { courses: { id: string; title: string; slug: string | null } | null }[])
    .map((i) => i.courses)
    .filter((c): c is { id: string; title: string; slug: string | null } => Boolean(c))
    .map((c) => ({ id: c.id, title: c.title, slug: c.slug }));
}

/** All active packs for the Explore marketplace. */
export async function getActivePacks(): Promise<Pack[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("course_packs")
    .select("id, title, description, price, thumbnail_url, is_active, boost_rank, course_pack_items(courses:course_id(id, title, slug))")
    .eq("is_active", true)
    .order("boost_rank", { ascending: false })
    .order("created_at", { ascending: false });

  return ((data ?? []) as unknown as {
    id: string; title: string; description: string | null;
    price: number | string | null; thumbnail_url: string | null;
    course_pack_items: unknown;
  }[]).map((p) => {
    const courses = mapCourses(p.course_pack_items);
    return {
      id: p.id, title: p.title, description: p.description,
      price: Number(p.price ?? 0), priceLabel: formatDZD(Number(p.price ?? 0)),
      thumbnailUrl: p.thumbnail_url, courseCount: courses.length, courses,
    };
  });
}

/** A single pack (buy page). */
export async function getPack(packId: string): Promise<Pack | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("course_packs")
    .select("id, title, description, price, thumbnail_url, course_pack_items(courses:course_id(id, title, slug))")
    .eq("id", packId)
    .maybeSingle();
  if (!data) return null;
  const p = data as unknown as {
    id: string; title: string; description: string | null;
    price: number | string | null; thumbnail_url: string | null; course_pack_items: unknown;
  };
  const courses = mapCourses(p.course_pack_items);
  return {
    id: p.id, title: p.title, description: p.description,
    price: Number(p.price ?? 0), priceLabel: formatDZD(Number(p.price ?? 0)),
    thumbnailUrl: p.thumbnail_url, courseCount: courses.length, courses,
  };
}

/** All packs (incl. inactive) for super-admin management. */
export async function getAllPacksForAdmin(): Promise<Pack[]> {
  const admin = createAdminClient();
  const { data } = await (admin as unknown as {
    from: (t: string) => { select: (c: string) => { order: (c: string, o: { ascending: boolean }) => Promise<{ data: unknown }> } };
  })
    .from("course_packs")
    .select("id, title, description, price, thumbnail_url, course_pack_items(courses:course_id(id, title, slug))")
    .order("created_at", { ascending: false });

  return ((data ?? []) as unknown as {
    id: string; title: string; description: string | null;
    price: number | string | null; thumbnail_url: string | null; course_pack_items: unknown;
  }[]).map((p) => {
    const courses = mapCourses(p.course_pack_items);
    return {
      id: p.id, title: p.title, description: p.description,
      price: Number(p.price ?? 0), priceLabel: formatDZD(Number(p.price ?? 0)),
      thumbnailUrl: p.thumbnail_url, courseCount: courses.length, courses,
    };
  });
}
