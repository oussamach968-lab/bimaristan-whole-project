"use server";

import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/supabase/auth";
import { cleanRichInput } from "@/lib/rich-text";

const NOTE_MAX_TEXT = 5000;

export type NoteResult = { ok: true; noteId: string } | { ok: false; error: string };

/** Save or update a note for a question in a session. Empty body = delete. */
export async function saveNote(
  questionId: string,
  body: string,
  sessionModuleId: string,
  sessionModuleTitle: string
): Promise<NoteResult> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Not signed in." };

  const supabase = await createClient();
  const clean = cleanRichInput(body);
  const trimmed = clean.html;
  if (clean.text.length > NOTE_MAX_TEXT) return { ok: false, error: `This note is too long (maximum ${NOTE_MAX_TEXT} characters).` };

  if (!trimmed) {
    // Empty → delete the note if it exists.
    await (supabase as unknown as { from: (t: string) => { delete: () => { eq: (k: string, v: string) => { eq: (k: string, v: string) => Promise<unknown> } } } }).from("qcm_notes").delete().eq("user_id", me.id).eq("question_id", questionId);
    return { ok: true, noteId: "" };
  }

  const { data, error } = await (supabase as unknown as {
    from: (t: string) => {
      upsert: (v: Record<string, unknown>, o: { onConflict: string }) => {
        select: (c: string) => { single: <T>() => Promise<{ data: T | null; error: { message: string } | null }> }
      };
      delete: () => { eq: (k: string, v: string) => { eq: (k: string, v: string) => Promise<{ error: unknown }> } };
    };
  })
    .from("qcm_notes")
    .upsert(
      {
        user_id: me.id,
        question_id: questionId,
        session_module_id: sessionModuleId,
        session_module_title: sessionModuleTitle,
        body: trimmed,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,question_id" }
    )
    .select("id")
    .single<{ id: string }>();

  if (error) return { ok: false, error: error.message };
  return { ok: true, noteId: data?.id ?? "" };
}
