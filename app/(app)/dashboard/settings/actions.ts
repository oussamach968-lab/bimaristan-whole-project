"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { PRESET_AVATAR_PATHS, presetFor } from "@/lib/avatars";

export type SettingsResult = { ok: true } | { ok: false; error: string };

/** Update the signed-in user's display name and avatar URL. */
export async function updateProfile(
  fullName: string,
  avatarUrl: string
): Promise<SettingsResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Not signed in." };

  const name = fullName.trim();
  if (!name) return { ok: false, error: "Name can't be empty." };
  if (name.length > 120) return { ok: false, error: "Name is too long." };

  const avatar = avatarUrl.trim();
  // A photo link (http/https) or one of the built-in avatars.
  if (avatar && !/^https?:\/\//i.test(avatar) && !PRESET_AVATAR_PATHS.includes(avatar)) {
    return { ok: false, error: "Picture must be a valid http(s) image URL." };
  }
  if (avatar.length > 2000) return { ok: false, error: "That picture link is too long." };

  const supabase = await createClient();
  const { error } = await (supabase as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => {
        eq: (k: string, val: string) => Promise<{ error: { message: string } | null }>;
      };
    };
  })
    .from("users")
    .update({ full_name: name, avatar_url: avatar || null })
    .eq("id", me.id);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard", "layout"); // the sidebar name and photo come from the layout
  return { ok: true };
}

/**
 * First-time avatar choice (and the "change avatar" buttons): saves one of the
 * built-in avatars. With null, picks one for the person.
 */
export async function chooseAvatar(src: string | null): Promise<SettingsResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Not signed in." };
  const chosen = src ?? presetFor(me.id).src;
  if (!PRESET_AVATAR_PATHS.includes(chosen)) return { ok: false, error: "Unknown avatar." };

  const supabase = await createClient();
  const { error } = await (supabase as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => {
        eq: (k: string, val: string) => Promise<{ error: { message: string } | null }>;
      };
    };
  })
    .from("users")
    .update({ avatar_url: chosen })
    .eq("id", me.id);
  if (error) return { ok: false, error: "Could not save your avatar. Please try again." };
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

/** Change the signed-in user's password (verifies the current one first). */
export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<SettingsResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Not signed in." };
  if (newPassword.length < 8)
    return { ok: false, error: "New password must be at least 8 characters." };

  const supabase = await createClient();

  // Verify the current password by re-authenticating.
  const { error: verifyErr } = await supabase.auth.signInWithPassword({
    email: me.email,
    password: currentPassword,
  });
  if (verifyErr) return { ok: false, error: "Current password is incorrect." };

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return { ok: false, error: error.message };

  return { ok: true };
}
