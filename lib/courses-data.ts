import { assets } from "@/lib/assets";

/* ------------------------------------------------------------------ */
/*  My Courses (frame 94:3138)                                          */
/* ------------------------------------------------------------------ */

export const continueLearning = {
  badge: "Last Watched",
  title: "Advanced Cardiology: Hemodynamics & ECG Analysis",
  instructor: "Dr. Elias Vance",
  module: "Module 4: Ventricular Tachycardia Patterns",
  progress: 74,
  poster: assets.courseHeartHero,
  // course this hero resumes into
  href: "/dashboard/courses/preview",
};

export type CourseCard = {
  id: string;
  slug?: string | null;
  category: string;
  title: string;
  instructor: string;
  nextLesson: string;
  progress: number;
  image: string;
  /** Real progress (from SQL 0041). Absent on the demo data. */
  completedLessons?: number;
  totalLessons?: number;
  completed?: boolean;
  favorite?: boolean;
  /** Last lesson completed, or the enrollment date when nothing is completed yet. */
  lastActivityAt?: string | null;
};

export const myCourses: CourseCard[] = [
  {
    id: "neurology",
    category: "Neurology",
    title: "Clinical Neuroanatomy & Pathways",
    instructor: "Prof. Sarah Chen",
    nextLesson: "4.2 The Spinothalamic Tract",
    progress: 42,
    image: assets.courseNeurology,
  },
  {
    id: "pediatrics",
    category: "Pediatrics",
    title: "Developmental Milestones & Growth",
    instructor: "Dr. James Wilson",
    nextLesson: "2.5 Psychosocial Assessment (1-3 yrs)",
    progress: 89,
    image: assets.coursePediatrics,
  },
  {
    id: "pharmacology",
    category: "Pharmacology",
    title: "Mechanism of Action: Antibiotics",
    instructor: "Dr. Elena Rodriguez",
    nextLesson: "1.1 Cell Wall Synthesis Inhibitors",
    progress: 12,
    image: assets.coursePharmacology,
  },
  {
    id: "pathology",
    category: "Pathology",
    title: "General Pathology: Inflammation",
    instructor: "Prof. Marcus Thorne",
    nextLesson: "3.3 Chemical Mediators",
    progress: 65,
    image: assets.coursePathology,
  },
];

export const courseFilters = ["Active Courses", "Completed", "Favorites"] as const;

export const studyActivity = {
  hours: "12.5h",
  caption: "This Week",
  delta: "+14%",
  deltaCaption: "vs last week",
  // relative bar heights (%) — one highlighted (index 3)
  bars: [50, 67, 33, 100, 75, 67, 50],
  highlightIndex: 3,
};

/* ------------------------------------------------------------------ */
/*  Course Preview (frame 92:2300)                                     */
/* ------------------------------------------------------------------ */

export const coursePreview = {
  eyebrow: "Module 4: Advanced Diagnostics",
  title: "Introduction to Cardiovascular Pathology",
  poster: assets.coursePreviewVideo,
  elapsed: "12:45",
  duration: "28:00",
  progress: 45,
  tabs: ["Notes", "Resources", "Transcript"] as const,
};

export type LessonResource = {
  id: string;
  name: string;
  kind: string; // e.g. "PDF • 4.2 MB"
};

/** Frame 93:2672 — "Lesson Resources" downloads shown under the Resources tab. */
export const lessonResources: LessonResource[] = [
  { id: "ecg-guide", name: "ECG Interpretation Guide", kind: "PDF • 4.2 MB" },
  { id: "case-studies", name: "Pathology Case Studies", kind: "PDF • 2.8 MB" },
  { id: "slides", name: "Lecture Slides", kind: "PPTX • 6.1 MB" },
];

export type PreviewLesson = {
  id: string;
  label: string;
  state: "done" | "playing" | "locked";
};

export type PreviewModule = {
  id: string;
  eyebrow: string;
  title: string;
  state: "collapsed" | "current" | "locked";
  lessons: PreviewLesson[];
};

export const courseContent = {
  lessons: 24,
  total: "12h 45m total",
  modules: [
    {
      id: "m1",
      eyebrow: "Module 1",
      title: "Clinical Foundations",
      state: "collapsed",
      lessons: [
        { id: "1.1", label: "1.1 Introduction to the Course", state: "done" },
        { id: "1.2", label: "1.2 History Taking Basics", state: "done" },
      ],
    },
    {
      id: "m4",
      eyebrow: "Module 4",
      title: "Advanced Diagnostics",
      state: "current",
      lessons: [
        { id: "4.1", label: "4.1 Introduction to Path...", state: "playing" },
        { id: "4.2", label: "4.2 Electrocardiography", state: "locked" },
        { id: "4.3", label: "4.3 Module Quiz", state: "locked" },
      ],
    },
    {
      id: "m5",
      eyebrow: "Module 5",
      title: "Surgical Intervention",
      state: "locked",
      lessons: [],
    },
  ] satisfies PreviewModule[],
};
