"use client";

import { useState, useRef } from "react";
import { NotebookPen, Check, Loader2, X } from "lucide-react";

import { saveNote } from "@/app/(app)/dashboard/qcm/session/note-actions";
import { RichTextEditor } from "@/components/shared/rich-text-editor";

import { T, useT } from "@/components/i18n/lang-provider";
interface QuestionNoteProps {
  questionId: string;
  sessionModuleId: string;
  sessionModuleTitle: string;
  initialNote?: string;
}

export function QuestionNote({
  questionId,
  sessionModuleId,
  sessionModuleTitle,
  initialNote = "",
}: QuestionNoteProps) {
  const tUi = useT();
  const [open, setOpen] = useState(!!initialNote);
  const [text, setText] = useState(initialNote);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function handleChange(val: string) {
    setText(val);
    setSaved(false);
    if (timer.current) clearTimeout(timer.current);
    // Auto-save 800ms after the user stops typing.
    timer.current = setTimeout(() => persist(val), 800);
  }

  async function persist(val: string) {
    setSaving(true);
    setNoteError(null);
    const res = await saveNote(questionId, val, sessionModuleId, sessionModuleTitle);
    setSaving(false);
    if (!res.ok) {
      setNoteError(res.error);
      return;
    }
    setSaved(true);
  }

  return (
    <div className="mt-4">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-qcm-line px-3 py-1.5 text-xs font-medium text-qcm-muted hover:border-qcm-blue hover:text-qcm-blue dark:border-white/15 dark:text-muted-foreground"
        >
          <NotebookPen className="size-3.5" />
          {initialNote ? <T>{"Edit note"}</T> : <T>{"Add note"}</T>}
        </button>
      ) : (
        <div className="rounded-xl border border-qcm-blue/30 bg-qcm-blue/5 p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-qcm-blue">
              <NotebookPen className="size-3.5" /> <T>My note</T>
            </span>
            <div className="flex items-center gap-2">
              {saving && <Loader2 className="size-3 animate-spin text-qcm-muted dark:text-muted-foreground" />}
              {saved && !saving && <Check className="size-3 text-qcm-teal" />}
              <button onClick={() => setOpen(false)} className="text-qcm-muted hover:text-foreground dark:text-muted-foreground">
                <X className="size-3.5" />
              </button>
            </div>
          </div>
          <RichTextEditor
            value={text}
            onChange={handleChange}
            placeholder={tUi("Write your note here…")}
            minHeight={220}
            maxChars={5000}
            ariaLabel="My note"
            testId="note-editor"
            autoFocus
          />
          {noteError && (
            <p role="alert" className="mt-2 text-xs font-medium text-destructive"><T>{noteError}</T></p>
          )}
          <div className="mt-2 flex items-center justify-between">
            <p className="text-[10px] text-qcm-muted dark:text-muted-foreground"><T>Also auto-saved while you type</T></p>
            <button
              onClick={() => persist(text)}
              disabled={saving || !text.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-qcm-blue px-4 py-1.5 text-xs font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="size-3 animate-spin" /> : saved ? <Check className="size-3" /> : null}
              {saving ? <T>{"Saving…"}</T> : saved ? <T>{"Saved"}</T> : <T>{"Save"}</T>}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
