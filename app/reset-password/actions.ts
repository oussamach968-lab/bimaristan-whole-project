"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type ResetResult = { error: string } | undefined;

/** Save the new password, close the recovery session and send the student to sign in. */
export async function updatePassword(_prev: ResetResult, formData: FormData): Promise<ResetResult> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  if (password.length > 128) return { error: "Password is too long." };
  if (password !== confirm) return { error: "The two passwords don't match." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your reset link has expired. Please request a new one." };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    const m = error.message.toLowerCase();
    if (m.includes("different from the old") || m.includes("same")) {
      return { error: "Choose a password you haven't used before." };
    }
    if (m.includes("weak") || m.includes("password")) return { error: error.message };
    return { error: "Could not update your password. Please try again." };
  }

  // Sign in again with the new password: that is also where the device limit is applied.
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login?reset=ok");
}
