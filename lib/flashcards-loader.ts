import { createClient } from "@/lib/supabase/server";

export type FlashcardOption = { text: string; isCorrect: boolean };

export type Flashcard = {
  questionId: string;
  prompt: string;
  explanation: string | null;
  options: FlashcardOption[];
  lastWrongAt: string;
};

/**
 * Build the student's "review" deck: every question whose MOST RECENT answer
 * was wrong. Once they later answer a question correctly, it drops off the deck.
 * RLS ensures only the signed-in user's own attempt answers are visible.
 */
export async function getWrongAnswerCards(): Promise<Flashcard[]> {
  const supabase = await createClient();

  // 1. All of this user's per-question answers, newest first (RLS-scoped).
  const { data: ansData } = await supabase
    .from("qcm_attempt_answers")
    .select("question_id, is_correct, answered_at")
    .order("answered_at", { ascending: false });

  const answers = (ansData ?? []) as unknown as {
    question_id: string;
    is_correct: boolean;
    answered_at: string;
  }[];

  // 2. Keep only the latest answer per question; collect those still wrong.
  const latest = new Map<string, { isCorrect: boolean; answeredAt: string }>();
  for (const a of answers) {
    if (!latest.has(a.question_id)) {
      latest.set(a.question_id, { isCorrect: a.is_correct, answeredAt: a.answered_at });
    }
  }
  const wrongIds: string[] = [];
  const wrongAt = new Map<string, string>();
  for (const [qid, v] of latest) {
    if (!v.isCorrect) {
      wrongIds.push(qid);
      wrongAt.set(qid, v.answeredAt);
    }
  }
  if (wrongIds.length === 0) return [];

  // 3. Load question text + explanation.
  const { data: qData } = await supabase
    .from("qcm_questions")
    .select("id, question_text, explanation")
    .in("id", wrongIds);

  const questions = (qData ?? []) as unknown as {
    id: string;
    question_text: string;
    explanation: string | null;
  }[];

  // 4. Load options for those questions.
  const { data: optData } = await supabase
    .from("qcm_options")
    .select("question_id, option_text, is_correct, sort_order")
    .in("question_id", wrongIds)
    .order("sort_order", { ascending: true });

  const optsByQ = new Map<string, FlashcardOption[]>();
  for (const o of (optData ?? []) as unknown as {
    question_id: string;
    option_text: string;
    is_correct: boolean;
  }[]) {
    if (!optsByQ.has(o.question_id)) optsByQ.set(o.question_id, []);
    optsByQ.get(o.question_id)!.push({ text: o.option_text, isCorrect: o.is_correct });
  }

  // 5. Assemble, newest-wrong first.
  const cards: Flashcard[] = questions.map((q) => ({
    questionId: q.id,
    prompt: q.question_text,
    explanation: q.explanation,
    options: optsByQ.get(q.id) ?? [],
    lastWrongAt: wrongAt.get(q.id) ?? "",
  }));
  cards.sort((a, b) => (a.lastWrongAt < b.lastWrongAt ? 1 : -1));
  return cards;
}
