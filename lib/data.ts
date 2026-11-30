import { assets } from "@/lib/assets";

export type Course = {
  id: string;
  title: string;
  year: string;
  description: string;
  price: string;
  image: string;
  imageAlt: string;
};

/** Course cards — copy, prices and year badges are verbatim from Figma. */
export const courses: Course[] = [
  {
    id: "cardiologie-4",
    title: "Cardiologie 4th year",
    year: "4th Year",
    description:
      "From basic rhythms to complex arrhythmias. Essential for clinical rotations.",
    price: "2100 DA",
    image: assets.courseCardio,
    imageAlt: "Open cardiology textbook with ECG traces",
  },
  {
    id: "physiologie-neuro-2",
    title: "Physiologie Neuro",
    year: "2nd Year",
    description:
      "Deep dive into brain structures and their clinical correlations for board exams.",
    price: "1200 DA",
    image: assets.coursePhysio,
    imageAlt: "Brain MRI films laid out on a lightbox",
  },
  {
    id: "neurologie-4",
    title: "Neurologie 4th year",
    year: "4th Year",
    description:
      "Deep dive into brain structures and their clinical correlations for board exams.",
    price: "2300 DA",
    image: assets.courseNeuro,
    imageAlt: "Neurologist reviewing brain scans",
  },
  {
    id: "radiologie-3",
    title: "Radiologie 3rd year",
    year: "3rd Year",
    description:
      "From basic rhythms to complex arrhythmias. Essential for clinical rotations.",
    price: "1400 DA",
    image: assets.courseRadio,
    imageAlt: "Radiographs on a viewing panel",
  },
];

export type PlanFeature = { label: string; included: boolean };

export type Plan = {
  id: string;
  name: string;
  price: string;
  period: string;
  features: PlanFeature[];
  cta: string;
  /** Figma variants: white card / tinted featured card / navy card */
  variant: "basic" | "featured" | "premium";
  recommended?: boolean;
};

/** Pricing — Basic shows excluded items with ✕ icons in Figma. */
export const plans: Plan[] = [
  {
    id: "monthly",
    name: "Monthly",
    price: "300 DA",
    period: "/ Month",
    features: [
      { label: "Access to all QCMs", included: true },
      { label: "Access to the flashcards", included: true },
    ],
    cta: "Start monthly",
    variant: "basic",
  },
  {
    id: "6months",
    name: "6 Months",
    price: "800 DA",
    period: "/ 6 Months",
    features: [
      { label: "Access to all QCMs", included: true },
      { label: "Access to the flashcards", included: true },
    ],
    cta: "Start 6 months",
    variant: "featured",
  },
  {
    id: "yearly",
    name: "Yearly",
    price: "1200 DA",
    period: "/ Year",
    features: [
      { label: "Access to all QCMs", included: true },
      { label: "Access to the flashcards", included: true },
    ],
    cta: "Start yearly",
    variant: "premium",
    recommended: true,
  },
];

export const navLinks = [
  { label: "Mecary", href: "#mecary" },
  { label: "Courses", href: "#courses" },
  { label: "QCM", href: "#features" },
  { label: "Ai", href: "#features" },
  { label: "Exam calculator", href: "/exam-calculator" },
  { label: "What's new", href: "/changelog" },
];
