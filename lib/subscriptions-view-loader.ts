import { createClient, createAdminClient } from "@/lib/supabase/server";

export type SubRow = {
  id: string;
  faculty: string;
  year: string;
  status: string;
  amount: number;
  startedAt: string | null;
  expiresAt: string | null;
  isCurrent: boolean;
};

async function nameMaps() {
  const supabase = await createClient();
  const [{ data: facs }, { data: yrs }] = await Promise.all([
    supabase.from("qcm_faculties").select("id, name"),
    supabase.from("qcm_years").select("id, label"),
  ]);
  const facMap = new Map<string, string>(
    ((facs ?? []) as { id: string; name: string }[]).map((f) => [f.id, f.name])
  );
  const yrMap = new Map<string, string>(
    ((yrs ?? []) as { id: string; label: string }[]).map((y) => [y.id, y.label])
  );
  return { facMap, yrMap };
}

/** A student's subscription history (newest first), with the current one flagged. */
export async function getMySubscriptions(userId: string): Promise<SubRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_subscriptions")
    .select("id, faculty_id, year_id, status, amount, starts_at, expires_at, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  const { facMap, yrMap } = await nameMaps();
  const now = Date.now();

  return ((data ?? []) as unknown as {
    id: string; faculty_id: string; year_id: string; status: string;
    amount: number | string | null; starts_at: string | null; expires_at: string | null;
  }[]).map((s) => ({
    id: s.id,
    faculty: facMap.get(s.faculty_id) ?? "—",
    year: yrMap.get(s.year_id) ?? "—",
    status: s.status,
    amount: Number(s.amount ?? 0),
    startedAt: s.starts_at,
    expiresAt: s.expires_at,
    isCurrent: s.status === "active" && (!s.expires_at || new Date(s.expires_at).getTime() > now),
  }));
}

export type AdminSubRow = {
  id: string;
  student: string;
  faculty: string;
  year: string;
  startedAt: string | null;
  expiresAt: string | null;
};

/** Super admin: every student's ACTIVE (non-expired) subscription. */
export async function getAllActiveSubscriptions(): Promise<AdminSubRow[]> {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data } = await (admin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          gt: (k: string, v: string) => {
            order: (c: string, o: { ascending: boolean }) => Promise<{ data: unknown }>;
          };
        };
      };
    };
  })
    .from("qcm_subscriptions")
    .select("id, user_id, faculty_id, year_id, starts_at, expires_at")
    .eq("status", "active")
    .gt("expires_at", nowIso)
    .order("expires_at", { ascending: true });

  const rows = (data ?? []) as {
    id: string; user_id: string; faculty_id: string; year_id: string;
    starts_at: string | null; expires_at: string | null;
  }[];

  // Resolve student names + faculty/year names.
  const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
  const names = new Map<string, string>();
  if (userIds.length) {
    const { data: us } = await (admin as unknown as {
      from: (t: string) => { select: (c: string) => { in: (k: string, v: string[]) => Promise<{ data: unknown }> } };
    })
      .from("users").select("id, full_name, email").in("id", userIds);
    for (const u of (us ?? []) as { id: string; full_name: string | null; email: string | null }[]) {
      names.set(u.id, u.full_name || u.email || "—");
    }
  }
  const { facMap, yrMap } = await nameMaps();

  return rows.map((r) => ({
    id: r.id,
    student: names.get(r.user_id) ?? "—",
    faculty: facMap.get(r.faculty_id) ?? "—",
    year: yrMap.get(r.year_id) ?? "—",
    startedAt: r.starts_at,
    expiresAt: r.expires_at,
  }));
}

export type PurchasedCourse = {
  id: string;
  title: string;
  slug: string;
  category: string;
  source: string;
  enrolledAt: string | null;
};

/** A student's purchased/enrolled courses. */
export async function getMyPurchasedCourses(userId: string): Promise<PurchasedCourse[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("enrollments")
    .select("source, created_at, courses:course_id ( id, title, slug, status, categories:category_id ( name ) )")
    .eq("student_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: false });

  return ((data ?? []) as unknown as {
    source: string; created_at: string | null;
    courses: { id: string; title: string; slug: string | null; status: string; categories: { name: string } | null } | null;
  }[])
    .filter((r) => r.courses && r.courses.status !== "archived")
    .map((r) => ({
      id: r.courses!.id,
      title: r.courses!.title,
      slug: r.courses!.slug ?? r.courses!.id,
      category: r.courses!.categories?.name ?? "Course",
      source: r.source,
      enrolledAt: r.created_at,
    }));
}
