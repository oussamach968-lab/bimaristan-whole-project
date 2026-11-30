/** Shared flashcard types and the spaced-repetition rule (also enforced in SQL 0039). */

export type FlashLevel = "hard" | "medium" | "easy";

/** Hard returns tomorrow, Medium in 3 days, Easy in 10 days. */
export const LEVEL_DAYS: Record<FlashLevel, number> = { hard: 1, medium: 3, easy: 10 };

/** Display order of the three rating buttons. */
export const LEVELS: FlashLevel[] = ["hard", "medium", "easy"];

export const LEVEL_LABEL: Record<FlashLevel, string> = {
  hard: "Hard",
  medium: "Medium",
  easy: "Easy",
};

export const LIMITS = { decks: 50, subDecksPerDeck: 30, cardsPerDeck: 500, text: 2000, html: 10000, title: 80, description: 300 } as const;

export function isLevel(v: unknown): v is FlashLevel {
  return v === "hard" || v === "medium" || v === "easy";
}

export type Deck = {
  id: string;
  title: string;
  description: string | null;
  createdAt: string;
  /** Set for a sub-deck (SQL 0042); null for a normal deck. */
  parentId: string | null;
};

/** Counts of the cards that sit directly in this deck. */
export type DeckWithStats = Deck & { total: number; due: number; newCards: number };

/** A top-level deck with its sub-decks and the counts of the whole branch. */
export type DeckNode = DeckWithStats & {
  subDecks: DeckWithStats[];
  allTotal: number;
  allDue: number;
  allNew: number;
};

/** Group a flat list of decks into top-level decks with their sub-decks (newest first, sub-decks oldest first). */
export function buildDeckTree(decks: DeckWithStats[]): DeckNode[] {
  const subsBy = new Map<string, DeckWithStats[]>();
  for (const d of decks) {
    if (d.parentId) subsBy.set(d.parentId, [...(subsBy.get(d.parentId) ?? []), d]);
  }
  return decks
    .filter((d) => !d.parentId)
    .map((d) => {
      const subs = (subsBy.get(d.id) ?? []).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return {
        ...d,
        subDecks: subs,
        allTotal: d.total + subs.reduce((n, x) => n + x.total, 0),
        allDue: d.due + subs.reduce((n, x) => n + x.due, 0),
        allNew: d.newCards + subs.reduce((n, x) => n + x.newCards, 0),
      };
    });
}

/** "Parent › Sub" for a sub-deck, the plain title otherwise. */
export function deckPath(deck: Pick<Deck, "id" | "title" | "parentId">, all: Pick<Deck, "id" | "title">[]): string {
  const parent = deck.parentId ? all.find((x) => x.id === deck.parentId) : null;
  return parent ? `${parent.title} › ${deck.title}` : deck.title;
}

export type Card = {
  id: string;
  deckId: string;
  front: string;
  back: string;
  difficulty: FlashLevel | null;
  nextReviewAt: string;
  lastReviewedAt: string | null;
  reviewCount: number;
};

/** A card in a study queue (the Revision deck also shows which deck it comes from). */
export type StudyCard = Card & { deckTitle: string };

/** "New", "Due now" or "In 3 days" for a card. */
export function dueText(card: Pick<Card, "difficulty" | "nextReviewAt">, now = Date.now()): string {
  const due = new Date(card.nextReviewAt).getTime();
  if (due <= now) return "Due now";
  const days = Math.max(1, Math.round((due - now) / 86_400_000));
  return days <= 1 ? "Tomorrow" : `In ${days} days`;
}
