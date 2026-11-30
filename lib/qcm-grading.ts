/**
 * How one QCM question is graded. Used by the practice-session grader (server)
 * and by the results screen (browser), so both always agree.
 *
 *   Fully correct : every right option picked, no wrong one        -> 1
 *   Partially     : only right options picked, but not all of them -> right picked / right options
 *                   (AB when ABC is right = 2 of 3)
 *   Wrong         : at least ONE wrong option picked               -> 0
 *                   (ABD when ABC is right scores 0, even with 2 right picks)
 *   Unanswered    : nothing picked                                 -> 0
 *
 * The exam grader (supabase/migrations/0038) applies exactly the same rule.
 */
export type GradeKind = "full" | "partial" | "wrong" | "unanswered";

export type QuestionGrade = {
  kind: GradeKind;
  /** Credit for the question, 0..1. */
  fraction: number;
  rightPicked: number;
  rightTotal: number;
};

export function gradeQuestion(
  correct: ReadonlySet<string>,
  picked: ReadonlySet<string>
): QuestionGrade {
  const rightTotal = correct.size;
  if (picked.size === 0) {
    return { kind: "unanswered", fraction: 0, rightPicked: 0, rightTotal };
  }
  let rightPicked = 0;
  let wrongPicked = 0;
  for (const id of picked) {
    if (correct.has(id)) rightPicked++;
    else wrongPicked++;
  }
  if (wrongPicked > 0 || rightTotal === 0 || rightPicked === 0) {
    return { kind: "wrong", fraction: 0, rightPicked, rightTotal };
  }
  if (rightPicked >= rightTotal) {
    return { kind: "full", fraction: 1, rightPicked, rightTotal };
  }
  return { kind: "partial", fraction: rightPicked / rightTotal, rightPicked, rightTotal };
}
