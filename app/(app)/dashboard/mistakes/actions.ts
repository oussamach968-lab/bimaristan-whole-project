"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { isUuid } from "@/lib/academic-types";
import { looseClient } from "@/lib/loose-db";
import { cardFromQuestion } from "@/lib/flashcard-format";
import { FLASHCARDS_SUBSCRIPTION_MESSAGE, canUseFlashcards } from "@/lib/flashcard-access";

type Result = { ok: true; deckId: string; deckTitle: string } | { ok: false; error: string };

const MISTAKES_DECK = "Mistakes";

/**
 * Copy one of the student's mistakes into a flashcard deck. The card shows the
 * question with its options on the front, and the correct answer plus the
 * explanation on the back. `deckId` is an existing deck of the student, or
 * "new" to use (or create) a deck called "Mistakes".
 */
export async function addMistakeToDeck(questionId: string, deckId: string): Promise<Result> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!(await canUseFlashcards(me))) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
  if (!isUuid(questionId)) return { ok: false, error: "Question not found." };
  if (deckId !== "new" && !isUuid(deckId)) return { ok: false, error: "Deck not found." };

  const db = await looseClient();

  // The student must have answered this question (their own attempts only, by RLS).
  const { data: answered } = await db
    .from("qcm_attempt_answers")
    .select("question_id")
    .eq("question_id", questionId)
    .limit(1);
  if (!Array.isArray(answered) || answered.length === 0) {
    return { ok: false, error: "You can only add questions you have answered." };
  }

  // Resolve the target deck.
  let targetId = deckId;
  let targetTitle = MISTAKES_DECK;
  if (deckId === "new") {
    const { data: existing } = await db
      .from("flashcard_decks")
      .select("id, title")
      .eq("user_id", me.id)
      .eq("title", MISTAKES_DECK)
      .is("parent_id", null)
      .limit(1);
    const found = (Array.isArray(existing) ? existing[0] : null) as { id: string; title: string } | null;
    if (found) {
      targetId = found.id;
    } else {
      const created = await db
        .from("flashcard_decks")
        .insert({ user_id: me.id, title: MISTAKES_DECK, description: "Questions copied from my Mistakes notebook" })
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
    const { data: deck } = await db.from("flashcard_decks").select("id, title, parent_id").eq("id", deckId).maybeSingle();
    if (!deck) return { ok: false, error: "Deck not found." };
    const d = deck as { title: string; parent_id?: string | null };
    targetTitle = d.title;
    if (d.parent_id) {
      const { data: parent } = await db.from("flashcard_decks").select("title").eq("id", d.parent_id).maybeSingle();
      if (parent) targetTitle = `${(parent as { title: string }).title} › ${d.title}`;
    }
  }

  // Build the card from the question.
  const [{ data: q }, { data: opts }] = await Promise.all([
    db.from("qcm_questions").select("question_text, question_text_en, explanation, explanation_en").eq("id", questionId).maybeSingle(),
    db.from("qcm_options").select("option_text, option_text_en, is_correct, sort_order").eq("question_id", questionId).order("sort_order", { ascending: true }),
  ]);
  const qr = q as { question_text: string | null; question_text_en: string | null; explanation: string | null; explanation_en: string | null } | null;
  if (!qr) return { ok: false, error: "Question not found." };
  const questionText = (qr.question_text ?? qr.question_text_en ?? "").trim();
  if (!questionText) return { ok: false, error: "This question has no text to copy." };

  const { front, back } = cardFromQuestion({
    questionText,
    options: ((opts ?? []) as { option_text: string | null; option_text_en: string | null; is_correct: boolean }[]).map((o) => ({
      text: (o.option_text ?? o.option_text_en ?? "").trim(),
      isCorrect: !!o.is_correct,
    })),
    explanation: qr.explanation ?? qr.explanation_en,
  });

  const { error } = await db
    .from("flashcards")
    .insert({ deck_id: targetId, user_id: me.id, front, back, source_question_id: questionId });
  if (error) {
    const m = error.message;
    if (m.includes("uq_flashcards_deck_source")) return { ok: false, error: "This question is already in that deck." };
    if (m.includes("subscription_required")) return { ok: false, error: FLASHCARDS_SUBSCRIPTION_MESSAGE };
    if (m.includes("card_limit")) return { ok: false, error: "That deck is full (500 cards)." };
    return { ok: false, error: "Could not add the card. Please try again." };
  }

  revalidatePath("/dashboard/flashcards", "layout");
  revalidatePath("/dashboard/mistakes");
  return { ok: true, deckId: targetId, deckTitle: targetTitle };
}

type DelResult = { ok: true; count: number } | { ok: false; error: string };

/** Remove one question from my notebook. Answers and stats are kept. */
export async function removeMistake(questionId: string): Promise<DelResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!isUuid(questionId)) return { ok: false, error: "Question not found." };
  const { error } = await (await looseClient()).rpc("qcm_mistake_dismiss", { p_question: questionId });
  if (error) return { ok: false, error: "Could not remove it. Please try again." };
  revalidatePath("/dashboard/mistakes");
  revalidatePath("/dashboard");
  return { ok: true, count: 1 };
}

/** Remove all my mistakes (or only those of one module). */
export async function removeAllMistakes(moduleId: string | null): Promise<DelResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (moduleId && !isUuid(moduleId)) return { ok: false, error: "Module not found." };
  const { data, error } = await (await looseClient()).rpc("qcm_mistakes_dismiss_all", { p_module: moduleId });
  if (error) return { ok: false, error: "Could not remove them. Please try again." };
  revalidatePath("/dashboard/mistakes");
  revalidatePath("/dashboard");
  return { ok: true, count: Number(data) || 0 };
}
