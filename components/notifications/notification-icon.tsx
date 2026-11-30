import {
  Bell,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FilePlus2,
  Flag,
  Layers,
  MessageSquareReply,
  PlayCircle,
  ShoppingBag,
  UserPlus,
  XCircle,
  BookOpen,
  Briefcase,
  Heart,
  Gift,
} from "lucide-react";

import { cn } from "@/lib/utils";

const MAP: Record<string, { Icon: typeof Bell; tone: string }> = {
  subscription_ending: { Icon: CalendarClock, tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  course_ending: { Icon: CalendarClock, tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  new_lessons: { Icon: PlayCircle, tone: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  flashcards_due: { Icon: Layers, tone: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
  flag_reply: { Icon: MessageSquareReply, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  admin_subscription: { Icon: UserPlus, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  admin_course_purchase: { Icon: ShoppingBag, tone: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  admin_flag: { Icon: Flag, tone: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" },
  payment_review: { Icon: CreditCard, tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  payout_request: { Icon: CreditCard, tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  payout_sent: { Icon: CreditCard, tone: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  payout_confirmed: { Icon: CheckCircle2, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  payout_paid: { Icon: CheckCircle2, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  payment_confirmed: { Icon: CreditCard, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  payment_approved: { Icon: CheckCircle2, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  payment_rejected: { Icon: XCircle, tone: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" },
  b2b_request: { Icon: Briefcase, tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" },
  ambassador_earned: { Icon: Heart, tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
  ambassador_welcome: { Icon: Heart, tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
  ambassador_paid: { Icon: CheckCircle2, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  ambassador_gift_used: { Icon: Gift, tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
  book_bought: { Icon: BookOpen, tone: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300" },
  admin_new_questions: { Icon: FilePlus2, tone: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
};

export function NotificationIcon({ kind, className }: { kind: string; className?: string }) {
  const { Icon, tone } = MAP[kind] ?? { Icon: Bell, tone: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-foreground" };
  return (
    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", tone, className)}>
      <Icon className="size-[18px]" aria-hidden />
    </span>
  );
}
