import { Navbar } from "@/components/landing/navbar";
import { Hero } from "@/components/landing/hero";
import { Features } from "@/components/landing/features";
import { Courses } from "@/components/landing/courses";
import { Pricing, type LivePrice } from "@/components/landing/pricing";
import { adminDb } from "@/lib/manual-payments";
import { Cta } from "@/components/landing/cta";
import { getPublishedCourses } from "@/lib/courses-loader";
import { resolveThumb } from "@/lib/video-embed";
import { courses as mockCourses, type Course } from "@/lib/data";

export const revalidate = 300;

/** Live MCQ prices (active plans), grouped by length: lowest and highest across faculties/years. */
async function livePrices(): Promise<Record<string, LivePrice>> {
  try {
    const { data } = await adminDb().from("qcm_plans").select("duration, price").eq("is_active", true);
    const map: Record<string, string> = { "1month": "monthly", "6months": "6months", "1year": "yearly" };
    const out: Record<string, LivePrice> = {};
    for (const r of (data ?? []) as { duration: string; price: number | string }[]) {
      const id = map[r.duration];
      const n = Number(r.price);
      if (!id || !Number.isFinite(n)) continue;
      const cur = out[id];
      out[id] = cur ? { min: Math.min(cur.min, n), max: Math.max(cur.max, n) } : { min: n, max: n };
    }
    return out;
  } catch {
    return {};
  }
}

/** Figma frame 1:2 — "Landingpage" (course rail now reads real published courses) */
export default async function LandingPage() {
  const prices = await livePrices();
  let realCourses: Course[] = [];
  try {
    const published = await getPublishedCourses();
    realCourses = published.slice(0, 8).map((c, i) => {
      const thumb = resolveThumb(c.image);
      // Use the thumbnail only if it's a real image; videos/empty fall back.
      const image = thumb.type === "image" ? thumb.url : mockCourses[i % mockCourses.length].image;
      return {
        id: c.slug ?? c.id,
        title: c.title,
        year: c.year || c.category || "Course",
        description: c.description || "",
        price: c.price,
        image,
        imageAlt: c.title,
      };
    });
  } catch {
    realCourses = [];
  }

  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <Features />
        <Courses courses={realCourses} />
        <Pricing prices={prices} />
        <Cta />
      </main>
    </>
  );
}
