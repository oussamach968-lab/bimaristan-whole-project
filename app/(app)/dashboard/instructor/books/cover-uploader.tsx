"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus } from "lucide-react";

import { uploadCover } from "./actions";

/** The cover picture shown on Explore and on the book page. */
export function CoverUploader({ bookId, cover }: { bookId: string; cover: string | null }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10" data-testid="cover-box">
      <p className="text-sm font-semibold text-foreground">Cover picture</p>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <div className="relative aspect-[3/4] w-32 overflow-hidden rounded-md border border-qcm-line bg-qcm-tintbg shadow dark:border-white/15">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="size-full object-cover" data-testid="cover-img" />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-xs text-qcm-muted">No cover</span>
          )}
        </div>
        <div>
          <input
            ref={ref}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            data-testid="cover-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const fd = new FormData();
              fd.set("cover", f);
              setMsg(null);
              start(async () => {
                const r = await uploadCover(bookId, fd);
                if (!r.ok) setMsg(r.error);
                else router.refresh();
                if (ref.current) ref.current.value = "";
              });
            }}
          />
          <button type="button" disabled={pending} onClick={() => ref.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-qcm-line px-4 py-2 text-sm font-semibold text-foreground disabled:opacity-60 dark:border-white/15">
            <ImagePlus className="size-4" aria-hidden /> {pending ? "Uploading…" : cover ? "Change cover" : "Add cover"}
          </button>
          <p className="mt-2 text-xs text-qcm-muted dark:text-muted-foreground">JPG, PNG or WebP, up to 5 MB. A portrait picture (3:4) looks best.</p>
          {msg && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{msg}</p>}
        </div>
      </div>
    </section>
  );
}
