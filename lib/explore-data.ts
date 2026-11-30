import { assets } from "@/lib/assets";

/* ------------------------------------------------------------------ */
/*  Explore Marketplace (frame 98:3755)                                */
/* ------------------------------------------------------------------ */

export const viewTypes = ["All", "Individual Courses", "Course Packs", "Ebooks"] as const;

export const specialtyChips = [
  "All Years",
  "1st YEAR",
  "2nd YEAR",
  "3rd YEAR",
  "4th YEAR",
  "5th YEAR",
  "6th YEAR",
  "Resident",
  "Doctors",
] as const;

export const heroPack = {
  badge: "Bundle Pack",
  count: "12 Courses Included",
  title: "Clinical Mastery Bundle: Internal Medicine",
  description:
    "The ultimate roadmap for clinical rotations and residency prep. Includes comprehensive modules on Cardiology, Pulmonology, and Nephrology.",
  oldPrice: "$599.99",
  price: "$389.99",
  save: "SAVE 35%",
  trending: true,
  image: assets.packInternalMedicine,
};

export type CoursePack = {
  id: string;
  badge: string;
  count: string;
  title: string;
  description: string;
  price: string;
  ribbon?: string; // e.g. "NEW" or "SAVE 15%"
  image: string;
};

export const coursePacks: CoursePack[] = [
  {
    id: "surgical",
    badge: "Bundle",
    count: "8 Courses",
    title: "Surgical Mastery Pack",
    description: "Advanced techniques in general surgery, suturing, and trauma care.",
    price: "$249.99",
    ribbon: "NEW",
    image: assets.packSurgical,
  },
  {
    id: "pediatrics",
    badge: "Bundle",
    count: "6 Courses",
    title: "Pediatrics Essential Bundle",
    description: "From neonatal care to adolescent medicine. Complete clinical guide.",
    price: "$189.99",
    ribbon: "SAVE 15%",
    image: assets.packPediatrics,
  },
];

export type IndividualCourse = {
  id: string;
  category: string;
  year?: string | null;
  title: string;
  description: string;
  price: string;
  originalPrice?: string;
  discountPercent?: number;
  image: string;
  slug?: string;
  instructorName?: string | null;
  examDurationDays?: number | null;
  priceExam?: number | null;
  priceYearly?: number | null;
  priceLifetime?: number | null;
};

export const individualCourses: IndividualCourse[] = [
  {
    id: "ecg",
    category: "Cardiology",
    title: "Advanced ECG Interpretation",
    description: "Master the complexities of cardiac rhythms with Dr. Elias Thorne.",
    price: "$49.99",
    image: assets.courseEcg,
  },
  {
    id: "radiology",
    category: "Radiology",
    title: "Radiology Fundamentals",
    description: "Learn to interpret X-rays, CT scans, and MRIs with clinical precision.",
    price: "$64.99",
    image: assets.courseRadiology,
  },
  {
    id: "emergency",
    category: "Emergency",
    title: "Emergency Medicine 101",
    description: "Triage, stabilization, and acute care protocols for the ER.",
    price: "$59.99",
    image: assets.courseEmergency,
  },
  {
    id: "obgyn",
    category: "OBGYN",
    title: "OBGYN Clinical Rotations",
    description: "Essential knowledge for labor, delivery, and gynecological care.",
    price: "$54.99",
    image: "",
  },
];
