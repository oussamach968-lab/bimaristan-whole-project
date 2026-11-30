/** Shapes returned by the exam database functions (migration 0036). */

export type ExamPhase = "upcoming" | "open" | "ended" | "closed";
export type ExamStatus = "draft" | "published" | "closed" | "archived";
export type AttemptStatus = "in_progress" | "submitted" | "expired";
export type SelectionMode = "fixed" | "random";
export type ResultsRelease = "immediately" | "after_close";

export type ExamAttemptSummary = {
  id: string;
  attemptNo: number;
  status: AttemptStatus;
  startedAt: string;
  deadlineAt: string;
  submittedAt: string | null;
  questionCount: number;
  /** null until the result is released. */
  score: number | null;
  released: boolean;
};

export type ExamSummary = {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  status: ExamStatus;
  phase: ExamPhase;
  durationMinutes: number;
  startsAt: string | null;
  endsAt: string | null;
  questionCount: number;
  allowReview: boolean;
  resultsRelease: ResultsRelease;
  hasPassword: boolean;
  /** Attempts allowed for THIS student (includes any retake granted). */
  maxAttempts: number;
  attemptsUsed: number;
  activeAttemptId: string | null;
  canStart: boolean;
  attempts: ExamAttemptSummary[];
};

export type ExamOption = { id: string; text: string; textEn: string | null };

/** What a student sees while sitting the exam. Never includes correct answers. */
export type ExamQuestion = {
  id: string;
  position: number;
  text: string;
  textEn: string | null;
  imageUrl: string | null;
  options: ExamOption[];
  multiple: boolean;
  selected: string[];
};

export type ExamAttemptState =
  | {
      status: "ok";
      attemptId: string;
      examId: string;
      title: string;
      durationMinutes: number;
      remainingSeconds: number;
      questions: ExamQuestion[];
    }
  | { status: "finished" }
  | { status: "not_found" };

export type ReviewQuestion = {
  id: string;
  position: number;
  text: string;
  textEn: string | null;
  imageUrl: string | null;
  explanation: string | null;
  explanationEn: string | null;
  options: ExamOption[];
  multiple: boolean;
  correctOptionIds: string[];
  selected: string[];
  result: "correct" | "partial" | "incorrect" | "unanswered";
  /** How many of the right options the student picked, and how many there are. */
  rightPicked: number;
  rightTotal: number;
};

export type ExamResult =
  | {
      status: "ok";
      examId: string;
      title: string;
      attemptNo: number;
      attemptStatus: AttemptStatus;
      submittedAt: string | null;
      questionCount: number;
      score: number;
      correctCount: number;
      incorrectCount: number;
      /** Null for exams handed in before partial scoring existed. */
      partialCount: number | null;
      unansweredCount: number;
      allowReview: boolean;
      review: ReviewQuestion[] | null;
    }
  | {
      status: "pending";
      examId: string;
      title: string;
      attemptNo: number;
      attemptStatus: AttemptStatus;
      submittedAt: string | null;
      questionCount: number;
      endsAt: string | null;
      resultsRelease: ResultsRelease;
    }
  | { status: "in_progress" }
  | { status: "not_found" };

/* ---------------------------- start refusals ---------------------------- */
export type StartOutcome =
  | { status: "ok"; attemptId: string; resumed: boolean }
  | { status: "wrong_password"; attemptsLeft: number }
  | { status: "locked"; retryAfterSeconds: number }
  | { status: "password_required" }
  | { status: "not_available"; reason: "closed" | "not_open_yet" | "ended"; startsAt?: string }
  | { status: "no_attempts_left" }
  | { status: "no_questions" }
  | { status: "not_onboarded" }
  | { status: "not_eligible" }
  | { status: "not_found" }
  | { status: "error" };

/* -------------------------------- admin -------------------------------- */
export type AdminExamRow = {
  id: string;
  title: string;
  status: ExamStatus;
  durationMinutes: number;
  startsAt: string | null;
  endsAt: string | null;
  selectionMode: SelectionMode;
  questionCount: number;
  hasPassword: boolean;
  groupIds: string[];
  attempts: number;
  participants: number;
  createdAt: string;
};

export type CustomOptionDraft = { text: string; correct: boolean };
export type AdminExamItem =
  | { kind: "bank"; id: string; text: string; active: boolean; usable: boolean }
  | { kind: "custom"; id: string; text: string; explanation: string; options: CustomOptionDraft[] };

export type AdminExamDetail = {
  exam: {
    id: string;
    title: string;
    description: string | null;
    instructions: string | null;
    status: ExamStatus;
    durationMinutes: number;
    startsAt: string | null;
    endsAt: string | null;
    selectionMode: SelectionMode;
    questionCount: number | null;
    allowReview: boolean;
    resultsRelease: ResultsRelease;
    maxAttempts: number;
    hasPassword: boolean;
  };
  groupIds: string[];
  /** The ordered question list: bank picks and the admin's own questions. */
  items: AdminExamItem[];
  modules: { id: string; title: string; activeQuestions: number }[];
  attemptsCount: number;
};

export type AdminResultRow = {
  attemptId: string;
  userId: string;
  name: string;
  email: string | null;
  attemptNo: number;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  score: number | null;
  correctCount: number | null;
  incorrectCount: number | null;
  partialCount: number | null;
  unansweredCount: number | null;
  questionCount: number;
  extraAttempts: number;
};

export type AdminResults = {
  exam: { id: string; title: string; status: ExamStatus; durationMinutes: number; maxAttempts: number };
  stats: {
    eligibleStudents: number;
    participants: number;
    finished: number;
    inProgress: number;
    avgScore: number | null;
    minScore: number | null;
    maxScore: number | null;
  };
  rows: AdminResultRow[];
};

export type AcademicGroup = { id: string; label: string };

export type CatalogItem = { id: string; label: string; count?: number; usable?: boolean };
