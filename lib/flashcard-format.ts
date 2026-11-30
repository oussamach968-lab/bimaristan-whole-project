/** Turn staff-written explanation HTML into plain text for a flashcard. */
export function htmlToPlainText(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .replace(/<(script|style)[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|div|h[1-6])\s*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export type CardSource = {
  questionText: string;
  options: { text: string; isCorrect: boolean }[];
  explanation: string | null;
};

/** Front = question with its lettered options. Back = correct letters and the explanation. */
export function cardFromQuestion(src: CardSource, max = 2000): { front: string; back: string } {
  const cut = (s: string) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

  const optionLines = src.options.map((o, i) => `${LETTERS[i] ?? i + 1}. ${o.text}`);
  const front = cut([src.questionText.trim(), optionLines.length ? `\n${optionLines.join("\n")}` : ""].join("\n").trim());

  const correct = src.options
    .map((o, i) => (o.isCorrect ? `${LETTERS[i] ?? i + 1}. ${o.text}` : null))
    .filter((x): x is string => x !== null);
  const expl = htmlToPlainText(src.explanation);
  const back = cut(
    [correct.length ? `Correct answer${correct.length > 1 ? "s" : ""}:\n${correct.join("\n")}` : "", expl ? `Explanation:\n${expl}` : ""]
      .filter(Boolean)
      .join("\n\n")
      .trim() || "See the explanation in your QCM review."
  );
  return { front, back };
}
