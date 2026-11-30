import { redirect } from "next/navigation";

/** The QCM Bank page was folded into the dashboard (start a session, mistakes, rank and streak). */
export default function QcmBankPage() {
  redirect("/dashboard");
}
