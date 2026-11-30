"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { isUuid } from "@/lib/academic-types";
import { looseClient } from "@/lib/loose-db";
import { adminDb } from "@/lib/manual-payments";
import { htmlToPlainText } from "@/lib/flashcard-format";
import { FLASHCARDS_SUBSCRIPTION_MESSAGE, canUseFlashcards } from "@/lib/flashcard-access";
import { offlineCatalog, offlineScope } from "@/lib/qcm-offline";

export type DeckPick = { id: string; title: string };
type Result = { ok: true; deckId: string; deckTitle: string } | { ok: false; error: string };

const DEFAULT_DECK = "Mistakes";
const LETTERS = "ABCDEFGHIJ";

/** The student's decks, for the "Add to flashcards" picker in a session. */
export async function myDecksForPicker(): Promise<DeckPick[]> {
  const me = await getAppUser();
  if (!me) return [];
  const db = await looseClient();
  const { data } = await db.from("flashcard_decks").select("id, title, parent_id").eq("user_id", me.id).order("title", { ascending: true });
  const rows = (data ?? []) as { id: string; title: string; parent_id: string | null }[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  return rows
    .map((r) => ({ id: r.id, title: r.parent_id && byId.get(r.parent_id) ? `${byId.get(r.parent_id)!.title} › ${r.title}` : r.title }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * Make a flashcard from a question answered in a session.
 * Front = the question only. Back = the correct choice(s) only.
 * `deckId` is one of the student's decks, or "new" for a deck called "Mistakes".
 */
export async function addQuestionToFlashcards(questionId: string, deckId: string, lang: "fr" | "en" = "fr"): Promise<Result> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!(await canUseFlashcards(me))) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  if (!isUuid(questionId)) return { ok: false, error: "Question not found." };
  if (deckId !== "new" && !isUuid(deckId)) return { ok: false, error: "Deck not found." };

  // the question must be one the student can practise (their subscribed year)
  const admin = adminDb();
  const { data: qrow } = await admin
    .from("qcm_questions")
    .select("id, lesson_id, question_text, question_text_en, is_active")
    .eq("id", questionId)
    .maybeSingle();
  const q = qrow as { lesson_id: string; question_text: string | null; question_text_en: string | null; is_active: boolean } | null;
  if (!q || !q.is_active) return { ok: false, error: "Question not found." };
  const scope = await offlineScope();
  if (!scope.ok) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  if (!scope.scope.staff) {
    const allowed = new Set<string>();
    for (const u of await offlineCatalog(scope.scope)) for (const s of u.specialties) for (const l of s.lessons) allowed.add(l.id);
    if (!allowed.has(q.lesson_id)) return { ok: false, error: "This question is not in your subscription." };
  }

  const { data: opts } = await admin
    .from("qcm_options")
    .select("option_text, option_text_en, is_correct, sort_order")
    .eq("question_id", questionId)
    .order("sort_order", { ascending: true });
  const pick = (fr: string | null, en: string | null) => (lang === "en" && en?.trim() ? en : (fr ?? en ?? "")).trim();
  const front = htmlToPlainText(pick(q.question_text, q.question_text_en)).slice(0, 2000);
  if (!front) return { ok: false, error: "This question has no text to copy." };
  const correct = ((opts ?? []) as { option_text: string | null; option_text_en: string | null; is_correct: boolean }[])
    .map((o, i) => (o.is_correct ? `${LETTERS[i] ?? i + 1}. ${htmlToPlainText(pick(o.option_text, o.option_text_en))}` : null))
    .filter((x): x is string => !!x);
  if (correct.length === 0) return { ok: false, error: "This question has no correct answer to copy." };
  const back = correct.join("\n").slice(0, 2000);

  const db = await looseClient();
  let targetId = deckId;
  let targetTitle = DEFAULT_DECK;
  if (deckId === "new") {
    const { data: existing } = await db.from("flashcard_decks").select("id").eq("user_id", me.id).eq("title", DEFAULT_DECK).is("parent_id", null).limit(1);
    const found = (Array.isArray(existing) ? existing[0] : null) as { id: string } | null;
    if (found) targetId = found.id;
    else {
      const created = await db
        .from("flashcard_decks")
        .insert({ user_id: me.id, title: DEFAULT_DECK, description: "Questions I got wrong in my MCQ sessions" })
        .select("id")
        .single();
      if (created.error || !created.data) {
        const m = created.error?.message ?? "";
        if (m.includes("subscription_required")) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
        return { ok: false, error: m.includes("deck_limit") ? "You have reached the limit of 50 decks." : "Could not create the deck." };
      }
      targetId = (created.data as { id: string }).id;
    }
  } else {
    const { data: deck } = await db.from("flashcard_decks").select("id, title, user_id").eq("id", deckId).maybeSingle();
    const d = deck as { title: string; user_id: string } | null;
    if (!d || d.user_id !== me.id) return { ok: false, error: "Deck not found." };
    targetTitle = d.title;
  }

  const { error } = await db.from("flashcards").insert({ deck_id: targetId, user_id: me.id, front, back, source_question_id: questionId });
  if (error) {
    const m = error.message;
    if (m.includes("uq_flashcards_deck_source")) return { ok: false, error: "This question is already in that deck." };
    if (m.includes("subscription_required")) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
    if (m.includes("card_limit")) return { ok: false, error: "That deck is full (500 cards)." };
    return { ok: false, error: "Could not add the card. Please try again." };
  }
  revalidatePath("/dashboard/flashcards", "layout");
  return { ok: true, deckId: targetId, deckTitle: targetTitle };
}
