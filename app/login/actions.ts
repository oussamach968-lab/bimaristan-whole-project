"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { landingPathForRole } from "@/lib/supabase/auth";
import { enforceDeviceLimit } from "@/lib/devices";
import type { UserRole } from "@/lib/supabase/types";

export type AuthResult = { error: string } | undefined;

/** Email/password sign in. Returns an error string, or redirects on success. */
export async function signIn(
  _prev: AuthResult,
  formData: FormData
): Promise<AuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Email and password are required." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message };

  // Role-aware landing + status gate.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  let role: UserRole = "student";
  if (user) {
    const { data: appUser } = await supabase
      .from("users")
      .select("role, status")
      .eq("id", user.id)
      .single<{ role: UserRole; status: string }>();

    // Deactivated accounts cannot enter.
    if (appUser?.status === "deleted" || appUser?.status === "suspended") {
      await supabase.auth.signOut();
      return {
        error:
          appUser.status === "deleted"
            ? "This account has been deactivated."
            : "This account is suspended. Please contact support.",
      };
    }

    role = appUser?.role ?? "student";

    // Device limit: students may be signed in on at most 2 devices. Staff exempt.
    if (role === "student") {
      const check = await enforceDeviceLimit(user.id);
      if (!check.allowed) {
        await supabase.auth.signOut();
        return { error: check.reason };
      }
    }
  }

  revalidatePath("/", "layout");
  const next = String(formData.get("next") ?? "").trim();
  redirect(next || landingPathForRole(role));
}

/** Public sign up — always creates a `student` (staff are admin-created). */
export async function signUp(
  _prev: AuthResult,
  formData: FormData
): Promise<AuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();

  if (!email || !password) return { error: "Email and password are required." };
  if (password.length < 8)
    return { error: "Password must be at least 8 characters." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, role: "student" } },
  });
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
