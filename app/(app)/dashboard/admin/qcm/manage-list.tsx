"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, ChevronUp, Pencil, Trash2 } from "lucide-react";

import {
  deleteLesson,
  deleteSpecialty,
  renameLesson,
  renameSpecialty,
  reorderLessons,
} from "./actions";

export type ManageItem = {
  id: string;
  href: string;
  title: string;
  meta: string;
  inactive?: boolean;
  /** lessons inside a specialty, or questions inside a lesson (used in the delete warning) */
  count: number;
};

const iconBtn =
  "inline-flex size-9 items-center justify-center rounded-lg text-qcm-muted transition-colors hover:bg-black/5 hover:text-foreground disabled:opacity-30 dark:text-muted-foreground dark:hover:bg-white/10";

/**
 * A list of specialties or lessons with rename, delete and (lessons only) reorder.
 * Used by admins and moderators.
 */
export function ManageList({
  kind,
  parentId,
  items,
  emptyText,
}: {
  kind: "specialty" | "lesson";
  /** the specialty id when kind is "lesson" (needed to save the order) */
  parentId?: string;
  items: ManageItem[];
  emptyText: string;
}) {
  const router = useRouter();
  const [order, setOrder] = useState(items.map((i) => i.id));
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const byId = new Map(items.map((i) => [i.id, i]));
  const rows = order.map((id) => byId.get(id)).filter((x): x is ManageItem => !!x);
  const noun = kind === "lesson" ? "lesson" : "specialty";

  function move(index: number, dir: -1 | 1) {
    const to = index + dir;
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    [next[index], next[to]] = [next[to], next[index]];
    setOrder(next);
    setDirty(true);
    setMsg(null);
  }

  function saveOrder() {
    if (!parentId) return;
    setMsg(null);
    startTransition(async () => {
      const res = await reorderLessons(parentId, order);
      if (res.ok) {
        setDirty(false);
        setMsg({ ok: true, text: "Order saved." });
        router.refresh();
      } else setMsg({ ok: false, text: res.error });
    });
  }

  function saveName(id: string) {
    setMsg(null);
    startTransition(async () => {
      const res = kind === "lesson" ? await renameLesson(id, draft) : await renameSpecialty(id, draft);
      if (res.ok) {
        setEditing(null);
        setMsg({ ok: true, text: "Name saved." });
        router.refresh();
      } else setMsg({ ok: false, text: res.error });
    });
  }

  function confirmDelete(id: string) {
    setMsg(null);
    startTransition(async () => {
      const res = kind === "lesson" ? await deleteLesson(id) : await deleteSpecialty(id);
      if (res.ok) {
        setDeleting(null);
        setOrder((o) => o.filter((x) => x !== id));
        setMsg({ ok: true, text: `Deleted${res.questions ? ` (with ${res.questions} question${res.questions === 1 ? "" : "s"})` : ""}.` });
        router.refresh();
      } else {
        setDeleting(null);
        setMsg({ ok: false, text: res.error });
      }
    });
  }

  if (rows.length === 0) {
    return (
      <div>
        {msg && <Note msg={msg} />}
        <p className="rounded-xl border border-dashed border-qcm-line p-8 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
          {emptyText}
        </p>
      </div>
    );
  }

  return (
    <div data-testid={`manage-${kind}`}>
      {kind === "lesson" && rows.length > 1 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-qcm-muted dark:text-foreground/60">
            Use the arrows to change the order. Students see lessons in this order.
          </p>
          {dirty && (
            <button
              type="button"
              onClick={saveOrder}
              disabled={pending}
              data-testid="save-order"
              className="rounded-lg bg-qcm-blue px-4 py-1.5 text-xs font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save order"}
            </button>
          )}
        </div>
      )}
      {msg && <Note msg={msg} />}
      <div className="flex flex-col gap-2">
        {rows.map((it, i) => (
          <div
            key={it.id}
            data-testid="manage-row"
            className="rounded-xl border border-qcm-line bg-card dark:border-white/10"
          >
            {editing === it.id ? (
              <form
                className="flex flex-wrap items-center gap-2 p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveName(it.id);
                }}
              >
                <input
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={200}
                  aria-label={`New ${noun} name`}
                  data-testid="rename-input"
                  className="h-11 min-w-0 flex-1 basis-48 rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15"
                />
                <button
                  type="submit"
                  disabled={pending}
                  data-testid="rename-save"
                  className="h-11 rounded-lg bg-qcm-blue px-4 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
                >
                  {pending ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  disabled={pending}
                  className="h-11 rounded-lg border border-qcm-line px-4 text-sm font-medium text-foreground hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1 pr-2">
                <Link
                  href={it.href}
                  className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl p-4 hover:text-qcm-blue"
                >
                  <div className="min-w-0">
                    <p className="break-words font-medium text-foreground">
                      {it.title}
                      {it.inactive && (
                        <span className="ml-2 rounded bg-black/5 px-2 py-0.5 text-xs text-qcm-muted dark:bg-white/10 dark:text-muted-foreground">
                          inactive
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-qcm-muted dark:text-foreground/60">{it.meta}</p>
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-qcm-muted dark:text-muted-foreground" />
                </Link>
                <div className="flex shrink-0 items-center">
                  {kind === "lesson" && rows.length > 1 && (
                    <>
                      <button type="button" className={iconBtn} aria-label="Move up" data-testid="move-up" disabled={i === 0 || pending} onClick={() => move(i, -1)}>
                        <ChevronUp className="size-4" />
                      </button>
                      <button type="button" className={iconBtn} aria-label="Move down" data-testid="move-down" disabled={i === rows.length - 1 || pending} onClick={() => move(i, 1)}>
                        <ChevronDown className="size-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label={`Rename ${it.title}`}
                    data-testid="rename-btn"
                    disabled={pending}
                    onClick={() => {
                      setDeleting(null);
                      setMsg(null);
                      setDraft(it.title);
                      setEditing(it.id);
                    }}
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    type="button"
                    className={`${iconBtn} hover:text-red-600`}
                    aria-label={`Delete ${it.title}`}
                    data-testid="delete-btn"
                    disabled={pending}
                    onClick={() => {
                      setEditing(null);
                      setMsg(null);
                      setDeleting(it.id);
                    }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            )}
            {deleting === it.id && (
              <div className="flex flex-wrap items-center gap-2 border-t border-red-300 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10 px-4 py-3" role="group" aria-label="Confirm delete">
                <p className="min-w-0 flex-1 basis-56 text-sm text-foreground" data-testid="delete-warning">
                  Delete <strong className="break-words">{it.title}</strong>?{" "}
                  {kind === "specialty"
                    ? `This also deletes its ${it.count} lesson${it.count === 1 ? "" : "s"} and all their questions.`
                    : it.count > 0
                      ? `This also deletes its ${it.count} question${it.count === 1 ? "" : "s"}.`
                      : "It has no questions."}{" "}
                  This can't be undone.
                </p>
                <button
                  type="button"
                  onClick={() => confirmDelete(it.id)}
                  disabled={pending}
                  data-testid="delete-confirm"
                  className="h-10 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {pending ? "Deleting…" : "Yes, delete"}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(null)}
                  disabled={pending}
                  className="h-10 rounded-lg border border-qcm-line px-4 text-sm font-medium text-foreground hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Note({ msg }: { msg: { ok: boolean; text: string } }) {
  return (
    <p
      role="status"
      data-testid="manage-msg"
      className={`mb-3 rounded-lg px-3 py-2 text-sm font-medium ${msg.ok ? "bg-qcm-teal/10 text-qcm-teal" : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"}`}
    >
      {msg.text}
    </p>
  );
}
