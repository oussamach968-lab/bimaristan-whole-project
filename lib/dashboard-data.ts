import {Bookmark, BookOpenText, Calculator, BookX, Compass, CreditCard, GraduationCap, Timer, LayoutDashboard, NotebookPen, Settings, ShoppingCart, Wallet, WalletCards, type LucideIcon, Trophy} from "lucide-react";

import { assets } from "@/lib/assets";

/* ------------------------------------------------------------------ */
/*  Sidebar navigation (frames 40:15 / 50:268)                         */
/* ------------------------------------------------------------------ */
export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

export const dashboardNav: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "My Courses", href: "/dashboard/courses", icon: GraduationCap },
  { label: "My Books", href: "/dashboard/books", icon: BookOpenText },
  { label: "Mistakes Notebook", href: "/dashboard/mistakes", icon: BookX },
  { label: "Bookmarks", href: "/dashboard/bookmarks", icon: Bookmark },
  { label: "Flashcards", href: "/dashboard/flashcards", icon: WalletCards },
  { label: "Exam Blancs", href: "/dashboard/exams", icon: Timer },
  { label: "Exam calculator", href: "/exam-calculator", icon: Calculator },
  { label: "Explore", href: "/dashboard/explore", icon: Compass },
  { label: "My Wallet", href: "/wallet", icon: Wallet },
  { label: "Subscriptions", href: "/dashboard/subscriptions", icon: CreditCard },
  { label: "My Notes", href: "/dashboard/notes", icon: NotebookPen },
  { label: "Leaderboard", href: "/dashboard/leaderboard", icon: Trophy },
  { label: "Cart", href: "/dashboard/cart", icon: ShoppingCart },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];

export const currentUser = {
  name: "Dr . Oussama",
  role: "Medical student",
  avatar: assets.avatar,
};

/* ------------------------------------------------------------------ */
/*  Dashboard page (frame 39:14)                                       */
/* ------------------------------------------------------------------ */
export type Stat = {
  id: string;
  label: string;
  value: string;
  unit?: string;
  note: string;
  noteTone: "positive" | "primary";
  icon: "course" | "qcm" | "wallet";
};

export const dashboardStats: Stat[] = [
  {
    id: "completed",
    label: "Course completed",
    value: "12",
    note: "+1 This month",
    noteTone: "positive",
    icon: "course",
  },
  {
    id: "qcm",
    label: "QcM solved",
    value: "120",
    unit: "Questions",
    note: "65% Average",
    noteTone: "positive",
    icon: "qcm",
  },
  {
    id: "wallet",
    label: "Wallet Balance",
    value: "900",
    unit: "DZD",
    note: "TopUP your account",
    noteTone: "primary",
    icon: "wallet",
  },
];

export const continueLearning = {
  tag: "Neurology",
  title: "Advanced Pathology of the Central Nervous System",
  currentLesson:
    "Current Lesson: Clinical Manifestations of Ischemic Stroke",
  progress: 84,
  lessonsDone: 15,
  lessonsTotal: 18,
};

/** QcM Performance — weekday scores (chart is empty in Figma; data inferred). */
export const weeklyPerformance = [
  { day: "MON", value: 55 },
  { day: "TUE", value: 72 },
  { day: "WED", value: 40 },
  { day: "THU", value: 88 },
  { day: "FRI", value: 65 },
  { day: "SAT", value: 78 },
  { day: "SUN", value: 50 },
];

export type Activity = {
  id: string;
  title: string;
  meta: string;
  time: string;
  kind: "exam" | "video";
};

export const recentActivities: Activity[] = [
  {
    id: "a1",
    title: "Neurologie EMD25 constantine",
    meta: "Score : 40/70",
    time: "2h ago",
    kind: "exam",
  },
  {
    id: "a2",
    title: "Viewed : Anatomie de l’oeill",
    meta: "Lesson video",
    time: "5h ago",
    kind: "video",
  },
  {
    id: "a3",
    title: "Neurologie EMD23 constantine",
    meta: "Score : 30/70",
    time: "7h ago",
    kind: "exam",
  },
  {
    id: "a4",
    title: "Neurologie EMD24 constantine",
    meta: "Score : 60/70",
    time: "1D ago",
    kind: "exam",
  },
];

/* ------------------------------------------------------------------ */
/*  Wallet page (frame 46:242)                                         */
/* ------------------------------------------------------------------ */
export type Transaction = {
  id: string;
  reference: string;
  description: string;
  date: string;
  status: "SUCCESS";
  amount: string;
};

export const transactions: Transaction[] = Array.from({ length: 5 }).map(
  (_, i) => ({
    id: `t${i}`,
    reference: "#BIM-15890",
    description: "Bimaristan Card Redemption",
    date: "Oct 15, 2026",
    status: "SUCCESS" as const,
    amount: "+900 DZD",
  })
);

export const walletMeta = {
  balance: "900.00",
  currency: "DZD",
  brand: "BIMARISTAN",
  totalTransactions: 14,
  perPage: 5,
};
