/**
 * Turns pasted text (from Word, PDF or a .txt file) into questions.
 *
 * Accepted layout (very forgiving):
 *
 *   1. Question text ...
 *   A. option      (A) option   a) option   A- option   A/ option
 *   B. option
 *   C. option
 *   D. option
 *   E. option
 *   Réponse: A, C          (also: Answer / Réponses / Rép / Correct / Corrigé / الإجابة)
 *   Explication: ...       (also: Explanation / Justification / Commentaire / شرح)
 *
 * The correct options can also be marked on the option line itself with a
 * trailing "*", "✓", "✔", "✅" or "(correct)". Numbering of the questions is
 * optional when questions are separated by a blank line.
 *
 * Pure functions only: usable on the client and in tests.
 */

export type ParsedQuestion = {
  /** 1-based position in the pasted text */
  position: number;
  /** Number written in the source, if any (informational) */
  sourceNumber: string | null;
  question: string;
  options: string[];
  correct: number[];
  explanation: string;
  /** Problems that stop the question from being imported */
  errors: string[];
  /** Things worth a look, but not blocking */
  warnings: string[];
  /** The source lines this question was read from (shown when it has errors) */
  raw: string;
  /** Exam year / session read from a heading line above the question, if any */
  examYear: string | null;
  sessionType: "regular" | "rattrapage" | null;
};

const LETTERS = ["A", "B", "C", "D", "E"];

const OPTION_RE = /^\s*[([]?\s*([A-Ea-e])\s*[)\].\-–—:/]\s*(.*)$/;
const NUMBER_RE = /^\s*(?:(?:q(?:uestion|cm)?|س(?:ؤال)?)\s*[.°:#-]?\s*)?(\d{1,4})\s*[.)\-–—:/]\s*(.*)$/i;
const ANSWER_RE =
  /^\s*(?:bonnes?\s+)?(?:r[ée]ponses?|r[ée]p|answers?|ans|correct(?:e|ed)?(?:\s+answers?|\s+options?)?|corrig[ée]s?|solutions?|الإجابة(?:\s+الصحيحة)?|الجواب)\s*(?:\(s\))?\s*[:：=\-–]\s*(.*)$/i;
const EXPLANATION_RE =
  /^\s*(?:explications?|explanations?|justifications?|commentaires?|rationale|تفسير|شرح|التعليل)\s*[:：\-–]\s*(.*)$/i;

const MARK_END_RE = /\s*(?:\*+|✓|✔|✅|☑|\((?:correct(?:e)?|vrai|true|v)\)|\[(?:x|✓)\])\s*$/i;
const MARK_START_RE = /^\s*(?:\*+|✓|✔|✅|☑|\[(?:x|✓)\])\s*/i;

function normalize(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .replace(/​|﻿/g, "")
    .replace(/\t/g, " ")
    .split("\n")
    .map((l) => l.replace(/\s+$/g, ""));
}

type Context = { examYear: string | null; sessionType: "regular" | "rattrapage" | null };

const HEADER_WORDS =
  /(?<![\p{L}\p{N}])(?:examens?|exam|ann[ée]e|annee|year|session|s[ée]ance|ordinaires?|normale|regular|rattrapage|rattr|rattrap|sessions?|universitaire|promo|ann[ée]e|الدورة|عادية|استدراكية)(?![\p{L}\p{N}])/giu;

/**
 * A heading line such as "2024", "Examen 2024 – Rattrapage", "Session: ordinaire",
 * "Rattrapage 2023". Returns what it sets, or null if the line is not a heading.
 */
export function parseHeader(line: string): { year?: string; session?: "regular" | "rattrapage" } | null {
  const t = line.trim();
  if (!t || t.length > 70 || /[?]/.test(t)) return null;
  const yearM = /(?:^|[^\d])((?:19|20)\d{2})(?!\d)/.exec(t);
  const rat = /rattrap|استدراك/i.test(t);
  const ord = /ordinaire|normale|regular|عادية/i.test(t);
  if (!yearM && !rat && !ord) return null;
  const rest = t
    .replace(/(?:19|20)\d{2}(?:\s*[/-]\s*(?:19|20)?\d{2})?/g, " ")
    .replace(HEADER_WORDS, " ")
    .replace(/[\s:：\-–—/,.()|[\]#_*=]+/g, " ")
    .trim();
  if (rest) return null;
  const out: { year?: string; session?: "regular" | "rattrapage" } = {};
  if (yearM) out.year = yearM[1];
  if (rat) out.session = "rattrapage";
  else if (ord) out.session = "regular";
  return out;
}

function isSpecial(line: string): boolean {
  return ANSWER_RE.test(line) || EXPLANATION_RE.test(line);
}

/** Is there an "A" option within the next few non-empty lines? */
function hasOptionAAhead(lines: string[], from: number, includeSelf = false): boolean {
  let seen = 0;
  for (let j = includeSelf ? from : from + 1; j < lines.length && seen < 8; j++) {
    if (!lines[j].trim()) continue;
    seen++;
    const m = OPTION_RE.exec(lines[j]);
    if (m && m[1].toUpperCase() === "A") return true;
    // A numbered line that is itself followed by "A" means we ran into the next question.
    if (j > from && NUMBER_RE.test(lines[j]) && !m) return false;
  }
  return false;
}

/** Letters A–E in an answer line: "A, C", "AC", "A et C", "a/c". */
function lettersFrom(rest: string): { letters: number[]; tail: string } | null {
  const m = /^\s*([A-Ea-e](?:\s*(?:[,;/&+\-–]|et|and|ou|و)?\s*[A-Ea-e])*)(?![\p{L}\p{N}])(.*)$/iu.exec(rest);
  if (!m) return null;
  const group = m[1].replace(/\b(?:et|and|ou)\b/gi, " ");
  const letters = Array.from(
    new Set((group.match(/[A-Ea-e]/g) ?? []).map((l) => l.toUpperCase().charCodeAt(0) - 65))
  ).sort();
  let tail = m[2].replace(/^[\s.,;:)\-–—]+/, "");
  if (/^\s*$/.test(tail)) tail = "";
  return { letters, tail };
}

type Draft = {
  startLine: number;
  endLine: number;
  sourceNumber: string | null;
  question: string[];
  options: { text: string; marked: boolean }[];
  answerLetters: number[] | null;
  answerSeen: boolean;
  explanation: string[];
  stage: "question" | "options" | "explanation";
  ctx: Context;
};

function newDraft(startLine: number, sourceNumber: string | null, first: string, ctx: Context): Draft {
  return {
    startLine,
    endLine: startLine,
    sourceNumber,
    question: first ? [first] : [],
    options: [],
    answerLetters: null,
    answerSeen: false,
    explanation: [],
    stage: "question",
    ctx: { ...ctx },
  };
}

function isComplete(d: Draft): boolean {
  return d.answerSeen || d.explanation.length > 0 || d.options.length >= 5;
}

export function parseQuestions(text: string): ParsedQuestion[] {
  const lines = normalize(text);
  const drafts: Draft[] = [];
  let cur: Draft | null = null;
  let sawBlank = false;
  const ctx: Context = { examYear: null, sessionType: null };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      sawBlank = true;
      continue;
    }

    const optMatch = OPTION_RE.exec(line);
    const special = isSpecial(line);

    // ---- heading line: sets the exam year / session for the questions below ----
    if (!special && !optMatch && !(cur && cur.stage === "question" && cur.options.length === 0 && cur.question.length === 0)) {
      const h = parseHeader(line);
      if (h) {
        if (h.year) { ctx.examYear = h.year; if (!h.session) ctx.sessionType = null; }
        if (h.session) ctx.sessionType = h.session;
        sawBlank = true;
        continue;
      }
    }

    // ---- does a new question start here? ---------------------------------
    let startsNew = false;
    let sourceNumber: string | null = null;
    let firstText = line.trim();
    const num = NUMBER_RE.exec(line);
    const expectedLetter = cur ? LETTERS[cur.options.length] : "A";
    const looksLikeNextOption =
      !!optMatch && cur !== null && cur.stage !== "explanation" && optMatch[1].toUpperCase() === expectedLetter;

    if (!special && !looksLikeNextOption) {
      if (num && hasOptionAAhead(lines, i)) {
        startsNew = true;
        sourceNumber = num[1];
        firstText = num[2].trim();
      } else if (
        !num &&
        sawBlank &&
        (cur === null || isComplete(cur)) &&
        !optMatch &&
        hasOptionAAhead(lines, i)
      ) {
        startsNew = true;
      } else if (
        cur === null &&
        !optMatch &&
        hasOptionAAhead(lines, i)
      ) {
        startsNew = true;
      }
    }

    if (startsNew) {
      cur = newDraft(i, sourceNumber, firstText, ctx);
      drafts.push(cur);
      sawBlank = false;
      continue;
    }

    if (!cur) {
      // Text before the first question (title, instructions): ignore.
      sawBlank = false;
      continue;
    }

    cur.endLine = i;

    // ---- answer / explanation lines --------------------------------------
    const ans = ANSWER_RE.exec(line);
    if (ans) {
      const got = lettersFrom(ans[1]);
      cur.answerSeen = true;
      if (got && got.letters.length > 0) {
        cur.answerLetters = got.letters;
        if (got.tail) {
          cur.stage = "explanation";
          cur.explanation.push(got.tail);
        } else if (cur.stage !== "explanation") {
          cur.stage = "options";
        }
      }
      sawBlank = false;
      continue;
    }
    const exp = EXPLANATION_RE.exec(line);
    if (exp) {
      cur.stage = "explanation";
      if (exp[1].trim()) cur.explanation.push(exp[1].trim());
      sawBlank = false;
      continue;
    }

    // ---- options -----------------------------------------------------------
    if (looksLikeNextOption && optMatch) {
      let t = optMatch[2].trim();
      let marked = false;
      if (MARK_END_RE.test(t)) { marked = true; t = t.replace(MARK_END_RE, "").trim(); }
      else if (MARK_START_RE.test(t)) { marked = true; t = t.replace(MARK_START_RE, "").trim(); }
      cur.options.push({ text: t, marked });
      cur.stage = "options";
      sawBlank = false;
      continue;
    }

    // ---- continuation lines --------------------------------------------------
    const t = line.trim();
    if (cur.stage === "explanation") {
      cur.explanation.push(sawBlank ? "\n" + t : t);
    } else if (cur.stage === "options" && cur.options.length > 0 && !cur.answerSeen) {
      const last = cur.options[cur.options.length - 1];
      last.text = (last.text + " " + t).trim();
      if (MARK_END_RE.test(last.text)) { last.marked = true; last.text = last.text.replace(MARK_END_RE, "").trim(); }
    } else if (cur.stage === "question") {
      cur.question.push(t);
    } else {
      // text after the answer line with no explanation label: treat as explanation
      cur.stage = "explanation";
      cur.explanation.push(t);
    }
    sawBlank = false;
  }

  return drafts.map((d, idx) => finish(d, idx + 1, lines));
}

function finish(d: Draft, position: number, lines: string[]): ParsedQuestion {
  const errors: string[] = [];
  const warnings: string[] = [];
  const question = d.question.join(" ").replace(/\s+/g, " ").trim();
  const options = d.options.map((o) => o.text.replace(/\s+/g, " ").trim());

  if (!question) errors.push("The question text is empty.");
  if (options.length < 5) {
    errors.push(
      options.length === 0
        ? "No options found (they must start with A. B. C. D. E.)."
        : `Only ${options.length} option${options.length === 1 ? "" : "s"} found: all five (A to E) are needed.`
    );
  }
  if (options.some((o) => !o)) errors.push("One of the options is empty.");

  let correct: number[] = [];
  if (d.answerLetters && d.answerLetters.length) correct = d.answerLetters;
  const marked = d.options.map((o, i) => (o.marked ? i : -1)).filter((i) => i >= 0);
  if (correct.length === 0 && marked.length) correct = marked;
  else if (correct.length && marked.length && correct.join() !== marked.join()) {
    warnings.push("The marked options and the answer line disagree: the answer line was used.");
  }
  if (correct.length === 0) errors.push("No correct answer found (add a line like “Réponse: A, C”).");
  if (correct.some((c) => c >= options.length) && options.length >= 1) {
    errors.push("The answer points to an option that does not exist.");
  }

  const explanation = d.explanation.join(" ").replace(/ \n/g, "\n").replace(/[ \t]+/g, " ").trim();
  if (!explanation) warnings.push("No explanation found.");

  return {
    position,
    sourceNumber: d.sourceNumber,
    question,
    options: options.length >= 5 ? options.slice(0, 5) : options,
    correct: Array.from(new Set(correct)).sort(),
    explanation,
    errors,
    warnings,
    raw: lines.slice(d.startLine, d.endLine + 1).join("\n").trim(),
    examYear: d.ctx.examYear,
    sessionType: d.ctx.sessionType,
  };
}

/** Escape plain text for storage in the (HTML) explanation column. */
export function plainToHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}
