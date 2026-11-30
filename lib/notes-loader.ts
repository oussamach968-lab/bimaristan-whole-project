import { createClient } from "@/lib/supabase/server";

export type NoteRow = {
  id: string;
  questionId: string;
  questionText: string;
  body: string;
  sessionModuleId: string | null;
  sessionModuleTitle: string | null;
  updatedAt: string;
};

export type SessionGroup = {
  sessionModuleId: string | null;
  sessionModuleTitle: string;
  notes: NoteRow[];
};

export type CollectionRow = {
  id: string;
  name: string;
  createdAt: string;
  noteIds: string[];
};

export async function getMyNotes(userId: string): Promise<SessionGroup[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("qcm_notes")
    .select("id, question_id, body, session_module_id, session_module_title, updated_at, qcm_questions:question_id(question_text)")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  const rows = (data ?? []) as unknown as {
    id: string; question_id: string; body: string;
    session_module_id: string | null; session_module_title: string | null;
    updated_at: string;
    qcm_questions: { question_text: string } | null;
  }[];

  // Group by session.
  const map = new Map<string, SessionGroup>();
  for (const r of rows) {
    const key = r.session_module_id ?? "unsorted";
    if (!map.has(key)) {
      map.set(key, {
        sessionModuleId: r.session_module_id,
        sessionModuleTitle: r.session_module_title ?? "Unsorted notes",
        notes: [],
      });
    }
    map.get(key)!.notes.push({
      id: r.id,
      questionId: r.question_id,
      questionText: r.qcm_questions?.question_text ?? "—",
      body: r.body,
      sessionModuleId: r.session_module_id,
      sessionModuleTitle: r.session_module_title,
      updatedAt: r.updated_at,
    });
  }
  return Array.from(map.values());
}

export async function getMyCollections(userId: string): Promise<CollectionRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("note_collections")
    .select("id, name, created_at, note_collection_items(note_id)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  return ((data ?? []) as unknown as {
    id: string; name: string; created_at: string;
    note_collection_items: { note_id: string }[];
  }[]).map((c) => ({
    id: c.id,
    name: c.name,
    createdAt: c.created_at,
    noteIds: c.note_collection_items.map((i) => i.note_id),
  }));
}
