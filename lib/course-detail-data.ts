import { assets } from "@/lib/assets";

/* ------------------------------------------------------------------ */
/*  Course Detail / sales page (frame 102:194)                         */
/* ------------------------------------------------------------------ */

export const courseDetail = {
  breadcrumbs: ["Courses", "Internal Medicine", "Neurology"],
  title: "Advanced Clinical Neurology & Diagnostics",
  description:
    "A comprehensive exploration of neuroanatomy, localized diagnosis, and management of common neurological disorders for medical residents and advanced students.",
  rating: 4.9,
  ratingCount: "1,240 ratings",
  students: "8,450 students enrolled",
  updated: "Last updated 10/2023",
  instructor: {
    name: "Dr. Elias Vance, MD, PhD",
    avatar: assets.instructorVance,
    title: "Head of Neurology at Bimaristan Institute",
    rating: "4.9 Instructor Rating",
    reviews: "25,402 Reviews",
    studentCount: "112,500 Students",
    bio: [
      "Dr. Elias Vance is a board-certified neurologist with over 20 years of clinical and academic experience. He specialized in Cerebrovascular Diseases at Johns Hopkins and has since published over 50 peer-reviewed articles in major medical journals.",
      "At Bimaristan, he leads the Neurology faculty, focusing on creating high-yield clinical content that bridges the gap between textbooks and real-world hospital rounds. His teaching style is renowned for its clarity, logical progression, and emphasis on diagnostic reasoning.",
    ],
  },
  purchase: {
    poster: assets.courseDetailPoster,
    price: "$149.00",
    oldPrice: "$249.00",
    discount: "40% OFF",
    includes: [
      "24 hours on-demand video",
      "45 downloadable resources",
      "Full lifetime access to QCM Bank",
      "Certificate of completion",
    ],
  },
  curriculumMeta: "12 sections • 144 lectures • 24h 12m total length",
};

export type DetailLecture = {
  id: string;
  title: string;
  duration?: string;
  type: "video" | "resource";
  preview?: boolean;
};

export type DetailSection = {
  id: string;
  title: string;
  meta: string;
  lectures: DetailLecture[];
  open?: boolean;
};

export const curriculum: DetailSection[] = [
  {
    id: "s1",
    title: "Foundations of Neuroanatomy",
    meta: "4 lectures • 45m",
    open: true,
    lectures: [
      {
        id: "s1l1",
        title: "Functional Anatomy of the Cerebral Cortex",
        duration: "15:30",
        type: "video",
      },
      {
        id: "s1l2",
        title: "The Spinal Cord and Ascending Pathways",
        duration: "12:15",
        type: "video",
      },
      {
        id: "s1l3",
        title: "Anatomy Review PDF",
        type: "resource",
        preview: true,
      },
    ],
  },
  {
    id: "s2",
    title: "Stroke and Cerebrovascular Disease",
    meta: "8 lectures • 3h 15m",
    lectures: [],
  },
  {
    id: "s3",
    title: "Epilepsy and Paroxysmal Disorders",
    meta: "6 lectures • 2h 20m",
    lectures: [],
  },
];

export type StudentReview = {
  id: string;
  name: string;
  initials: string;
  avatarBg: string;
  avatarText: string;
  rating: number; // out of 5 (supports .5)
  body: string;
};

export const studentReviews: StudentReview[] = [
  {
    id: "r1",
    name: "Sarah Miller",
    initials: "SM",
    avatarBg: "#DBE1FF",
    avatarText: "#00174B",
    rating: 5,
    body: "The localization lectures are incredible. I finally understand the difference between UMN and LMN lesions in a way that actually makes sense during my rounds. Highly recommend for any IM resident.",
  },
  {
    id: "r2",
    name: "Ahmed Jaber",
    initials: "AJ",
    avatarBg: "#DAE2FD",
    avatarText: "#131B2E",
    rating: 4.5,
    body: "Excellent resource for board prep. The QCM bank is very similar to the actual board format. Dr. Vance explains complex topics like the brachial plexus with ease.",
  },
];
