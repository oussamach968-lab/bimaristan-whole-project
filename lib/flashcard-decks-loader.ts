import { looseClient } from "@/lib/loose-db";
import { deckPath, isLevel, type Card, type Deck, type DeckWithStats, type StudyCard } from "@/lib/flashcard-types";

type DeckRow = { id: string; title: string; description: string | null; created_at: string; parent_id: string | null };
const DECK_COLS = "id, title, description, created_at, parent_id";
type CardRow = {
  id: string;
  deck_id: string;
  front: string;
  back: string;
  difficulty: string | null;
  next_review_at: string;
  last_reviewed_at: string | null;
  review_count: number;
};

const CARD_COLS = "id, deck_id, front, back, difficulty, next_review_at, last_reviewed_at, review_count";

function toDeck(r: DeckRow): Deck {
  return { id: r.id, title: r.title, description: r.description, createdAt: r.created_at, parentId: r.parent_id ?? null };
}

function toCard(r: CardRow): Card {
  return {
    id: r.id,
    deckId: r.deck_id,
    front: r.front,
    back: r.back,
    difficulty: isLevel(r.difficulty) ? r.difficulty : null,
    nextReviewAt: r.next_review_at,
    lastReviewedAt: r.last_reviewed_at,
    reviewCount: r.review_count ?? 0,
  };
}

/** Every deck of the student (decks and sub-decks) with the counts of the cards directly in it (own rows only, by RLS). */
export async function getDecksWithStats(): Promise<DeckWithStats[]> {
  const db = await looseClient();
  const [decks, stats] = await Promise.all([
    db.from("flashcard_decks").select(DECK_COLS).order("created_at", { ascending: false }),
    db.rpc("flashcard_deck_stats"),
  ]);

  const by = new Map<string, { total: number; due: number; newCards: number }>();
  for (const s of (stats.data ?? []) as { deck_id: string; total: number | string; due: number | string; new_cards: number | string }[]) {
    by.set(s.deck_id, { total: Number(s.total), due: Number(s.due), newCards: Number(s.new_cards) });
  }
  return ((decks.data ?? []) as DeckRow[]).map((d) => ({
    ...toDeck(d),
    ...(by.get(d.id) ?? { total: 0, due: 0, newCards: 0 }),
  }));
}

export async function getDeck(deckId: string): Promise<Deck | null> {
  const db = await looseClient();
  const { data } = await db.from("flashcard_decks").select(DECK_COLS).eq("id", deckId).maybeSingle();
  return data ? toDeck(data as DeckRow) : null;
}

/** Every card of one deck, oldest first. */
export async function getDeckCards(deckId: string): Promise<Card[]> {
  const db = await looseClient();
  const { data } = await db.from("flashcards").select(CARD_COLS).eq("deck_id", deckId).order("created_at", { ascending: true });
  return ((data ?? []) as CardRow[]).map(toCard);
}

/**
 * Cards of one deck to study: only the due ones, or all of them.
 * A deck that has sub-decks also studies the cards of its sub-decks.
 */
export async function getDeckStudyCards(deckId: string, mode: "due" | "all", deckTitle: string): Promise<StudyCard[]> {
  const db = await looseClient();
  const { data: subs } = await db.from("flashcard_decks").select("id, title").eq("parent_id", deckId);
  const subRows = (Array.isArray(subs) ? subs : []) as { id: string; title: string }[];
  const titleOf = new Map<string, string>([[deckId, deckTitle], ...subRows.map((r) => [r.id, `${deckTitle} › ${r.title}`] as [string, string])]);

  let q = db.from("flashcards").select(CARD_COLS).in("deck_id", [...titleOf.keys()]);
  if (mode === "due") q = q.lte("next_review_at", new Date().toISOString());
  const { data } = await q.order("next_review_at", { ascending: true }).limit(200);
  return ((data ?? []) as CardRow[]).map((r) => ({ ...toCard(r), deckTitle: titleOf.get(r.deck_id) ?? deckTitle }));
}

/** The Revision deck: every due card of every deck and sub-deck, oldest due first. */
export async function getRevisionCards(limit = 200): Promise<StudyCard[]> {
  const db = await looseClient();
  const [cards, decks] = await Promise.all([
    db.from("flashcards").select(CARD_COLS).lte("next_review_at", new Date().toISOString()).order("next_review_at", { ascending: true }).limit(limit),
    db.from("flashcard_decks").select("id, title, parent_id"),
  ]);
  const all = ((decks.data ?? []) as { id: string; title: string; parent_id: string | null }[]).map((d) => ({ id: d.id, title: d.title, parentId: d.parent_id }));
  const pathOf = new Map(all.map((d) => [d.id, deckPath(d, all)]));
  return ((cards.data ?? []) as CardRow[]).map((r) => ({ ...toCard(r), deckTitle: pathOf.get(r.deck_id) ?? "" }));
}

/** How many cards are due right now across all decks (dashboard box + Revision deck). */
export async function getDueCount(): Promise<number> {
  const db = await looseClient();
  const { count } = await db
    .from("flashcards")
    .select("id", { count: "exact", head: true })
    .lte("next_review_at", new Date().toISOString());
  return count ?? 0;
}
