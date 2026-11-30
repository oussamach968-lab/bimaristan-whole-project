"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/supabase/auth";
import { isUuid } from "@/lib/academic-types";
import { looseClient } from "@/lib/loose-db";

type Result = { ok: true; on: boolean } | { ok: false; error: string };

/** Save (on) or remove (off) a question in my bookmarks. */
export async function setBookmark(questionId: string, on: boolean): Promise<Result> {
  const me = await getAppUser();
  if (!me) return { ok: false, error: "Please sign in." };
  if (!isUuid(questionId)) return { ok: false, error: "Question not found." };
  const db = await looseClient();
  if (on) {
    const { error } = await db.from("qcm_bookmarks").upsert({ user_id: me.id, question_id: questionId }, { onConflict: "user_id,question_id", ignoreDuplicates: true });
    if (error) return { ok: false, error: "Could not save the bookmark." };
  } else {
    await db.from("qcm_bookmarks").delete().eq("user_id", me.id).eq("question_id", questionId);
  }
  revalidatePath("/dashboard/bookmarks");
  return { ok: true, on };
}

/** Which of these questions are in my bookmarks. */
export async function bookmarkedAmong(ids: string[]): Promise<string[]> {
  const me = await getAppUser();
  if (!me) return [];
  const clean = ids.filter((x) => isUuid(x)).slice(0, 500);
  if (!clean.length) return [];
  const { data } = await (await looseClient()).from("qcm_bookmarks").select("question_id").eq("user_id", me.id).in("question_id", clean);
  return ((data ?? []) as { question_id: string }[]).map((r) => r.question_id);
}
