"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { addChangelogPost, deleteChangelogPost } from "./actions";

const input = "mt-1 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm dark:border-white/15";

export function PostForm() {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-3 rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10"
      data-testid="cl-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const r = await addChangelogPost(String(fd.get("title") ?? ""), String(fd.get("body") ?? ""), String(fd.get("date") ?? "") || null);
          setMsg(r.ok ? { ok: true, t: "Published." } : { ok: false, t: r.error });
          if (r.ok) {
            form.reset();
            router.refresh();
          }
        });
      }}
    >
      <p className="font-semibold text-foreground">New update</p>
      <label className="text-sm font-medium">Title<input name="title" required maxLength={160} placeholder="Offline mode is now on PC" className={`${input} h-10`} data-testid="cl-title" /></label>
      <label className="text-sm font-medium">Text (optional)<textarea name="body" maxLength={4000} rows={4} className={`${input} py-2`} data-testid="cl-body" /></label>
      <label className="w-48 text-sm font-medium">Date (optional)<input name="date" type="date" className={`${input} h-10`} /></label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-lg bg-qcm-blue px-5 py-2 text-sm font-semibold text-white disabled:opacity-60" data-testid="cl-save">Publish</button>
        {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700"}`} data-testid="cl-msg">{msg.t}</p>}
      </div>
    </form>
  );
}

export function DeletePost({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Delete this update?")) return;
        start(async () => {
          await deleteChangelogPost(id);
          router.refresh();
        });
      }}
      className="text-red-700"
      aria-label="Delete"
      data-testid="cl-delete"
    >
      <Trash2 className="size-4" />
    </button>
  );
}
