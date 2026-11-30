import { redirect } from "next/navigation";

/** The old wrong-questions deck is now the Mistakes notebook. Keep old links and bookmarks working. */
export default function OldFlashcardsPage(): never {
  redirect("/dashboard/mistakes");
}
