import { createClient } from "@/lib/supabase/server";
import { effectivePrice, formatDZD } from "@/lib/pricing";

export type CartItem = {
  courseId: string;
  title: string;
  slug: string;
  image: string | null;
  price: number;
  priceLabel: string;
};

export type CartView = { items: CartItem[]; total: number; totalLabel: string };

/** The student's cart with live effective prices + total. */
export async function getCart(userId: string): Promise<CartView> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("cart_items")
    .select("course_id, courses:course_id ( id, title, slug, price, thumbnail_url, status, discount_percent, discount_until )")
    .eq("user_id", userId)
    .order("added_at", { ascending: false });

  const items: CartItem[] = ((data ?? []) as unknown as {
    courses: {
      id: string; title: string; slug: string | null; price: number | string | null;
      thumbnail_url: string | null; status: string;
      discount_percent: number | null; discount_until: string | null;
    } | null;
  }[])
    .filter((r) => r.courses && r.courses.status === "published")
    .map((r) => {
      const c = r.courses!;
      const ep = effectivePrice(c.price, c.discount_percent, c.discount_until);
      return {
        courseId: c.id,
        title: c.title,
        slug: c.slug ?? c.id,
        image: c.thumbnail_url,
        price: ep.finalDZD,
        priceLabel: formatDZD(ep.finalDZD),
      };
    });

  const total = items.reduce((sum, i) => sum + i.price, 0);
  return { items, total, totalLabel: formatDZD(total) };
}

/** Number of items in the cart (for the nav badge). */
export async function getCartCount(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("cart_items")
    .select("course_id", { count: "exact", head: true })
    .eq("user_id", userId);
  return count ?? 0;
}
