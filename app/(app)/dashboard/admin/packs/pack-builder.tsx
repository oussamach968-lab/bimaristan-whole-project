"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Trash2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { createPack, deletePack, setPackCourses } from "./actions";

type CourseOpt = { id: string; title: string };
type PackView = { id: string; title: string; priceLabel: string; courses: { id: string; title: string }[] };

export function PackBuilder({ courses, packs }: { courses: CourseOpt[]; packs: PackView[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [thumb, setThumb] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function togglePick(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }
  function create() {
    setError(null);
    startTransition(async () => {
      const res = await createPack(title, Number(price) || 0, thumb, picked);
      if (!res.ok) setError(res.error);
      else {
        setTitle(""); setPrice(""); setThumb(""); setPicked([]);
        router.refresh();
      }
    });
  }
  function removePack(id: string) {
    startTransition(async () => {
      await deletePack(id);
      router.refresh();
    });
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-qcm-line bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Existing packs */}
      <section>
        <h2 className="text-lg font-semibold text-foreground">Packs ({packs.length})</h2>
        <div className="mt-4 space-y-3">
          {packs.length === 0 && (
            <p className="rounded-xl border border-dashed border-qcm-line p-6 text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
              No packs yet. Create one on the right →
            </p>
          )}
          {packs.map((p) => (
            <div key={p.id} className="rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-foreground">{p.title}</p>
                  <p className="text-xs text-qcm-muted dark:text-foreground/60">
                    {p.priceLabel} · {p.courses.length} courses
                  </p>
                </div>
                <button onClick={() => removePack(p.id)} disabled={pending} aria-label="Delete pack" className="text-qcm-muted hover:text-destructive dark:text-muted-foreground">
                  <Trash2 className="size-4" />
                </button>
              </div>
              {p.courses.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {p.courses.map((c) => (
                    <li key={c.id} className="rounded-full bg-black/5 px-2.5 py-1 text-xs text-foreground dark:bg-white/10">
                      {c.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Create pack */}
      <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
        <h2 className="text-lg font-semibold text-foreground">New pack</h2>
        <div className="mt-4 space-y-3">
          <div>
            <label className="text-sm font-medium text-foreground">Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} placeholder="e.g., 2nd Year Bundle" />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-sm font-medium text-foreground">Price (DZD)</label>
              <input value={price} onChange={(e) => setPrice(e.target.value)} type="number" min={0} className={inputClass} placeholder="0 = free" />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-foreground">Thumbnail URL (optional)</label>
            <input value={thumb} onChange={(e) => setThumb(e.target.value)} className={inputClass} placeholder="https://…" />
          </div>
          <div>
            <label className="text-sm font-medium text-foreground">Courses in this pack</label>
            <div className="mt-1 max-h-56 overflow-y-auto rounded-lg border border-qcm-line p-2 dark:border-white/15">
              {courses.length === 0 && <p className="p-2 text-sm text-qcm-muted dark:text-muted-foreground">No courses available.</p>}
              {courses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => togglePick(c.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm",
                    picked.includes(c.id) ? "bg-qcm-blue/10 text-foreground" : "text-foreground hover:bg-black/5 dark:hover:bg-white/5"
                  )}
                >
                  <span className={cn("flex size-5 items-center justify-center rounded border", picked.includes(c.id) ? "border-qcm-blue bg-qcm-blue text-white" : "border-qcm-line dark:border-white/15")}>
                    {picked.includes(c.id) && <Check className="size-3.5" />}
                  </span>
                  {c.title}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">{picked.length} selected</p>
          </div>
        </div>

        {error && <p className="mt-3 text-sm font-medium text-destructive">{error}</p>}

        <button onClick={create} disabled={pending || !title.trim()} className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60">
          <Plus className="size-4" /> {pending ? "Creating…" : "Create pack"}
        </button>
      </section>
    </div>
  );
}
