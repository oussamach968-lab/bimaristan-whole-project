import {
  Activity,
  Atom,
  Brain,
  Dna,
  Heart,
  HeartPulse,
  Microscope,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/*  QCM Bank overview (frame 69:583)                                   */
/* ------------------------------------------------------------------ */

export const qcmStats = {
  accuracy: {
    value: "68.4%",
    delta: "+2.1% this week",
    target: "Target: 75%",
    progress: 68, // bar fill %
  },
  percentile: {
    rank: "TOP 15%",
    caption: "Better than 75% of your mates",
    grades: ["A", "B", "C", "D", "E"],
  },
  streak: {
    days: "14 Days",
    week: [
      { label: "M", state: "done" },
      { label: "T", state: "done" },
      { label: "W", state: "done" },
      { label: "T", state: "active" },
      { label: "F", state: "todo" },
    ] as { label: string; state: "done" | "active" | "todo" }[],
  },
};

export type InProgressSession = {
  id: string;
  title: string;
  when: string;
  done: number;
  total: number;
  icon: LucideIcon;
};

export const inProgressSessions: InProgressSession[] = [
  {
    id: "cardio",
    title: "Unité 4 : Cardiologie",
    when: "2 hours ago",
    done: 23,
    total: 50,
    icon: HeartPulse,
  },
  {
    id: "neuro",
    title: "Unité 2 : Neurologie",
    when: "Yesterday",
    done: 12,
    total: 50,
    icon: Brain,
  },
];

export type KnowledgeGap = {
  id: string;
  topic: string;
  score: number;
  tone: "danger" | "warn" | "ok";
  filled: number; // segments filled (of 3)
};

export const knowledgeGaps: KnowledgeGap[] = [
  { id: "ana", topic: "AnatomieUE4", score: 42, tone: "danger", filled: 1 },
  { id: "histo", topic: "HistologieUE4", score: 58, tone: "warn", filled: 2 },
  { id: "immuno", topic: "Immunologie", score: 65, tone: "ok", filled: 2 },
];

export type PerfRow = {
  id: string;
  topic: string;
  kind: string;
  date: string;
  questions: number;
  score: number;
  tone: "teal" | "neutral";
  icon: LucideIcon;
};

export const recentPerformance: PerfRow[] = [
  {
    id: "p1",
    topic: "Anatomie UE3",
    kind: "Standard Quiz",
    date: "Oct 24, 2023",
    questions: 40,
    score: 82,
    tone: "teal",
    icon: Dna,
  },
  {
    id: "p2",
    topic: "Biophysique UE2",
    kind: "Quick Session",
    date: "Oct 22, 2023",
    questions: 25,
    score: 54,
    tone: "neutral",
    icon: Activity,
  },
  {
    id: "p3",
    topic: "Physiologie UE5",
    kind: "Final Mock",
    date: "Oct 19, 2023",
    questions: 100,
    score: 71,
    tone: "teal",
    icon: Microscope,
  },
];

/* ------------------------------------------------------------------ */
/*  New Session wizard (frame 75:2269)                                 */
/* ------------------------------------------------------------------ */

export const sessionSteps = [
  "Configuration",
  "Question Selection",
  "Summary",
] as const;

export type SessionMode = "basic" | "exam";
export type QuestionOrder = "regular" | "random";
export type SessionLang = "auto" | "fr" | "en";

export const sessionModes: {
  id: SessionMode;
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    id: "basic",
    title: "Basic",
    description: "Get immediate feedback and explanations after each answer.",
    icon: Stethoscope,
  },
  {
    id: "exam",
    title: "Exam",
    description: "Simulate exam conditions with a countdown timer.",
    icon: Activity,
  },
];

/* --- Step 2: Question Selection (frames 75:2628 / 77:178) --- */

export const quickSelectUnits = [
  { id: "u3", label: "Unité 3" },
  { id: "u4", label: "Unité 4" }, // active in Figma
  { id: "u5", label: "Unité 5" },
];

export type Lesson = { id: string; name: string; questions: number };

export type Specialty = {
  id: string;
  name: string;
  questions: number;
  iconBg: string; // pastel chip background from Figma
  icon: LucideIcon;
  lessons: Lesson[];
};

/** Each specialty expands (frames 77:17 / 77:364) into selectable lessons. */
export const specialties: Specialty[] = [
  {
    id: "anatomie",
    name: "Anatomie",
    questions: 1420,
    iconBg: "#FFDAD6",
    icon: Heart,
    lessons: [
      { id: "ana-oeil", name: "Anatomie de l’Œil", questions: 120 },
      { id: "ana-coeur", name: "Anatomie du Cœur", questions: 240 },
      { id: "ana-thorax", name: "Anatomie du Thorax", questions: 180 },
      { id: "ana-crane", name: "Anatomie du Crâne", questions: 260 },
      { id: "ana-abdomen", name: "Anatomie de l’Abdomen", questions: 300 },
      { id: "ana-membre", name: "Anatomie du Membre Supérieur", questions: 320 },
    ],
  },
  {
    id: "physiologie",
    name: "Physiologie",
    questions: 980,
    iconBg: "#DBE1FF",
    icon: Stethoscope,
    lessons: [
      { id: "phy-cardio", name: "Physiologie Cardiaque", questions: 220 },
      { id: "phy-renal", name: "Physiologie Rénale", questions: 260 },
      { id: "phy-resp", name: "Physiologie Respiratoire", questions: 240 },
      { id: "phy-neuro", name: "Physiologie Nerveuse", questions: 260 },
    ],
  },
  {
    id: "biophysique",
    name: "Biophysique",
    questions: 2150,
    iconBg: "#71F8E4",
    icon: Atom,
    lessons: [
      { id: "bio-optique", name: "Optique Médicale", questions: 520 },
      { id: "bio-radio", name: "Radioactivité", questions: 540 },
      { id: "bio-meca", name: "Mécanique des Fluides", questions: 560 },
      { id: "bio-thermo", name: "Thermodynamique", questions: 530 },
    ],
  },
  {
    id: "histologie",
    name: "Histologie",
    questions: 640,
    iconBg: "#DAE2FD",
    icon: Microscope,
    lessons: [
      { id: "his-oeil", name: "Histologie de l’Œil", questions: 160 },
      { id: "his-epith", name: "Tissu Épithélial", questions: 240 },
      { id: "his-conj", name: "Tissu Conjonctif", questions: 240 },
    ],
  },
];

export const questionsAvailable = 12450;

/** Lookup a lesson by id across all specialties. */
export function findLesson(id: string): Lesson | undefined {
  for (const s of specialties) {
    const l = s.lessons.find((x) => x.id === id);
    if (l) return l;
  }
  return undefined;
}

/**
 * Estimated minutes — calibrated to the Figma summary (120 questions ≈ 1h 45m,
 * i.e. ~0.875 min per question).
 */
export function estimateMinutes(selectedQuestions: number): number {
  return Math.round(selectedQuestions * 0.875);
}

/** Format minutes as "1h 45m" / "2h" / "45 mins" / "0 mins". */
export function formatDuration(minutes: number): string {
  if (minutes <= 0) return "0 mins";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m} mins`;
}
