import { assets } from "@/lib/assets";

/* ------------------------------------------------------------------ */
/*  QCM Session runner (frame 87:808)                                  */
/* ------------------------------------------------------------------ */

export type QuestionOption = { key: string; label: string };

export type SessionQuestion = {
  category: string;
  year: string;
  number: number;
  prompt: string;
  options: QuestionOption[];
  image?: string;
};

/** Featured question from the design, reused across the navigator. */
export const sessionQuestion: SessionQuestion = {
  category: "Anatomie",
  year: "2025",
  number: 14,
  prompt:
    "A 62-year-old male presents with sudden onset chest pain radiating to the left arm. An ECG shows ST-segment elevation in leads V1-V4. Which of the following is the most likely culprit artery?",
  image: assets.ecgDiagram,
  options: [
    { key: "A", label: "Right Coronary Artery (RCA)" },
    { key: "B", label: "Left Anterior Descending (LAD)" },
    { key: "C", label: "Circumflex Artery (LCx)" },
    { key: "D", label: "Left Main Coronary Artery" },
    { key: "E", label: "Posterior Descending Artery" },
  ],
};

export const sessionMeta = {
  totalQuestions: 60,
  navigatorCells: 25, // visible grid (frame shows 5×5)
  currentIndex: 14,
  answeredThrough: 13, // 1–13 answered
  progressPercent: 23,
  timeSoFarMin: 42,
  accuracy: 82,
  subjectStats: [
    { label: "Cardiology", value: 90 },
    { label: "Pneumology", value: 65 },
  ],
};

/* ------------------------------------------------------------------ */
/*  QCM Results (frame 77:539 / 91:1606)                               */
/* ------------------------------------------------------------------ */

export const resultsSummary = {
  badge: "Cardiology Session Finalized",
  title: "Excellent Performance!",
  description:
    "You've successfully completed the clinical reasoning module. Your mastery in hemodynamics is particularly impressive.",
  score: 85,
  timeTaken: "24m 12s",
  correct: "42/50",
};

export type CategoryScore = {
  label: string;
  value: number;
  tone: "ok" | "danger";
};

export const categoryBreakdown: CategoryScore[] = [
  { label: "ECG Interpretation", value: 95, tone: "ok" },
  { label: "Heart Failure", value: 82, tone: "ok" },
  { label: "Valvular Disorders", value: 64, tone: "danger" },
];

export const globalAverage = {
  value: 71,
  caption: "You are in the top 12% of applicants.",
};

export type ReviewItem = {
  id: string;
  number: number;
  category: string;
  difficulty: "Easy" | "Moderate" | "Hard";
  prompt: string;
  timeTaken: string;
  correctRate: number;
  correct: boolean;
};

export const reviewItems: ReviewItem[] = [
  {
    id: "q12",
    number: 12,
    category: "Cardiology",
    difficulty: "Moderate",
    prompt:
      "A 65-year-old male presents with exertional chest pain and a systolic crescendo-…",
    timeTaken: "42s taken",
    correctRate: 88,
    correct: true,
  },
  {
    id: "q13",
    number: 13,
    category: "Pharmacology",
    difficulty: "Hard",
    prompt:
      "Which of the following beta-blockers has been proven to reduce mortality in patients with…",
    timeTaken: "1m 05s taken",
    correctRate: 45,
    correct: false,
  },
  {
    id: "q14",
    number: 14,
    category: "Diagnostics",
    difficulty: "Easy",
    prompt:
      "The classic triad of aortic stenosis includes which of the following clinical symptoms?",
    timeTaken: "15s taken",
    correctRate: 92,
    correct: true,
  },
];
