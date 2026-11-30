"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { isUuid } from "@/lib/academic-types";
import { looseClient, type DbError } from "@/lib/loose-db";
import { LIMITS, isLevel, type FlashLevel } from "@/lib/flashcard-types";
import { FLASHCARDS_SUBSCRIPTION_MESSAGE, canUseFlashcards } from "@/lib/flashcard-access";
import { cleanRichInput } from "@/lib/rich-text";

type Ok<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function refresh() {
  revalidatePath("/dashboard/flashcards", "layout");
  revalidatePath("/dashboard");
}

function friendly(error: DbError): string {
  const m = error?.message ?? "";
  if (m.includes("subscription_required")) return FLASHCARDS_SUBSCRIPTION_MESSAGE;
  if (m.includes("subdeck_limit")) return `A deck can have up to ${LIMITS.subDecksPerDeck} sub-decks.`;
  if (m.includes("deck_limit")) return `You can have up to ${LIMITS.decks} decks.`;
  if (m.includes("nesting_not_allowed")) return "A sub-deck cannot have its own sub-decks.";
  if (m.includes("invalid_parent")) return "That deck was not found.";
  if (m.includes("parent_id") && m.includes("column")) return "Sub-decks need the latest database update (0042_flashcard_subdecks.sql).";
  if (m.includes("card_limit")) return `A deck can hold up to ${LIMITS.cardsPerDeck} cards.`;
  if (m.includes("uq_flashcards_deck_source")) return "This question is already in that deck.";
  if (m.includes("flashcards_front_len") || m.includes("flashcards_back_len")) return "Formatted cards need the latest database update (0046_flashcards_formatted_text.sql).";
  if (m.includes("card_not_found")) return "That card no longer exists.";
  if (m.includes("row-level security")) return "You can only change your own flashcards.";
  return "Something went wrong. Please try again.";
}

function cleanText(v: unknown, max: number): string {
  return String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max + 1);
}

/** Create a deck, or a sub-deck when `parentId` is given (one level only, enforced by the database). */
export async function createDeck(title: string, description: string, parentId: string | null = null): Promise<Ok<{ id: string }>> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!(await canUseFlashcards(me))) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  const t = cleanText(title, LIMITS.title);
  const d = cleanText(description, LIMITS.description);
  if (!t) return { ok: false, error: "Give the deck a name." };
  if (t.length > LIMITS.title) return { ok: false, error: `The name is limited to ${LIMITS.title} characters.` };
  if (d.length > LIMITS.description) return { ok: false, error: `The description is limited to ${LIMITS.description} characters.` };
  if (parentId !== null && !isUuid(parentId)) return { ok: false, error: "That deck was not found." };

  const db = await looseClient();
  const row: Record<string, unknown> = { user_id: me.id, title: t, description: d || null };
  if (parentId) row.parent_id = parentId;
  const { data, error } = await db
    .from("flashcard_decks")
    .insert(row)
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: friendly(error) };
  refresh();
  return { ok: true, id: (data as { id: string }).id };
}

export async function updateDeck(deckId: string, title: string, description: string): Promise<Ok> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!(await canUseFlashcards(me))) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  if (!isUuid(deckId)) return { ok: false, error: "Deck not found." };
  const t = cleanText(title, LIMITS.title);
  const d = cleanText(description, LIMITS.description);
  if (!t) return { ok: false, error: "Give the deck a name." };
  if (t.length > LIMITS.title) return { ok: false, error: `The name is limited to ${LIMITS.title} characters.` };
  if (d.length > LIMITS.description) return { ok: false, error: `The description is limited to ${LIMITS.description} characters.` };

  const db = await looseClient();
  const { error } = await db
    .from("flashcard_decks")
    .update({ title: t, description: d || null })
    .eq("id", deckId)
    .eq("user_id", me.id);
  if (error) return { ok: false, error: friendly(error) };
  refresh();
  return { ok: true };
}

export async function deleteDeck(deckId: string): Promise<Ok> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!(await canUseFlashcards(me))) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  if (!isUuid(deckId)) return { ok: false, error: "Deck not found." };
  const db = await looseClient();
  const { error } = await db.from("flashcard_decks").delete().eq("id", deckId).eq("user_id", me.id);
  if (error) return { ok: false, error: friendly(error) };
  refresh();
  return { ok: true };
}

export async function addCard(deckId: string, front: string, back: string): Promise<Ok> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!(await canUseFlashcards(me))) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  if (!isUuid(deckId)) return { ok: false, error: "Deck not found." };
  const fc = cleanRichInput(front);
  const bc = cleanRichInput(back);
  const f = fc.html;
  const b = bc.html;
  if (!fc.text) return { ok: false, error: "Write the front of the card (the question)." };
  if (!bc.text) return { ok: false, error: "Write the back of the card (the answer)." };
  if (fc.text.length > LIMITS.text || bc.text.length > LIMITS.text || f.length > LIMITS.html || b.length > LIMITS.html)
    return { ok: false, error: `Each side is limited to ${LIMITS.text} characters.` };

  const db = await looseClient();
  const { error } = await db.from("flashcards").insert({ deck_id: deckId, user_id: me.id, front: f, back: b });
  if (error) return { ok: false, error: friendly(error) };
  refresh();
  return { ok: true };
}

export async function updateCard(cardId: string, front: string, back: string): Promise<Ok> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!(await canUseFlashcards(me))) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  if (!isUuid(cardId)) return { ok: false, error: "Card not found." };
  const fc = cleanRichInput(front);
  const bc = cleanRichInput(back);
  const f = fc.html;
  const b = bc.html;
  if (!fc.text || !bc.text) return { ok: false, error: "Both sides of the card need text." };
  if (fc.text.length > LIMITS.text || bc.text.length > LIMITS.text || f.length > LIMITS.html || b.length > LIMITS.html)
    return { ok: false, error: `Each side is limited to ${LIMITS.text} characters.` };

  const db = await looseClient();
  const { error } = await db.from("flashcards").update({ front: f, back: b }).eq("id", cardId).eq("user_id", me.id);
  if (error) return { ok: false, error: friendly(error) };
  refresh();
  return { ok: true };
}

export async function deleteCard(cardId: string): Promise<Ok> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!(await canUseFlashcards(me))) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  if (!isUuid(cardId)) return { ok: false, error: "Card not found." };
  const db = await looseClient();
  const { error } = await db.from("flashcards").delete().eq("id", cardId).eq("user_id", me.id);
  if (error) return { ok: false, error: friendly(error) };
  refresh();
  return { ok: true };
}

/**
 * Rate a card Hard / Medium / Easy. The database computes the next review date
 * (1 / 3 / 10 days) with its own clock. Used by study mode and by the level
 * buttons in the deck list.
 */
export async function rateCard(
  cardId: string,
  level: FlashLevel,
  /** Study mode rates many cards in a row: skip the page refresh and call finishStudy() at the end. */
  silent = false
): Promise<Ok<{ nextReviewAt: string }>> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!(await canUseFlashcards(me))) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  if (!isUuid(cardId)) return { ok: false, error: "Card not found." };
  if (!isLevel(level)) return { ok: false, error: "Pick Hard, Medium or Easy." };

  const db = await looseClient();
  const { data, error } = await db.rpc("flashcard_review", { p_card: cardId, p_level: level });
  if (error) return { ok: false, error: friendly(error) };
  if (!silent) refresh();
  return { ok: true, nextReviewAt: String(data ?? "") };
}

/** Called once when a study session ends, so the deck counts and dashboard box update. */
export async function finishStudy(): Promise<Ok> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!(await canUseFlashcards(me))) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  refresh();
  return { ok: true };
}
