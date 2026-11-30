import type { AppUser } from "@/lib/supabase/types";
import { hasAnyActiveSubscription } from "@/lib/subscription-loader";

/** Shown when a student without an active QCM subscription tries to use flashcards. */
export const FLASHCARDS_SUBSCRIPTION_MESSAGE =
  "You don't have an active subscription. Please buy a subscription to use flashcards.";

/**
 * Flashcards are included with any active QCM subscription (any faculty, year or duration).
 * Staff who manage QCM content skip the check, like they do for QCM sessions.
 * Read-only: this never changes a subscription.
 */
export async function canUseFlashcards(user: Pick<AppUser, "id" | "role">): Promise<boolean> {
  if (user.role === "super_admin" || user.role === "admin" || user.role === "mod") return true;
  return hasAnyActiveSubscription(user.id);
}
