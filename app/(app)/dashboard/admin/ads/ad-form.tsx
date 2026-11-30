"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { createAd, deleteAd, updateAd } from "./actions";

export type AdFormInitial = {
  id: string;
  advertiser: string;
  title: string | null;
  linkUrl: string;
  placements: string[];
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  hasImage: boolean;
  hasMobile: boolean;
  v: string;
};

const input = "mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

function Preview({ file, url, label, ratio }: { file: File | null; url: string | null; label: string; ratio: string }) {
  const src = file ? URL.createObjectURL(file) : url;
  if (!src) return null;
  return (
    <figure className="mt-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={label} className="max-h-48 w-auto rounded-lg border border-qcm-line dark:border-white/15" />
      <figcaption className="mt-1 text-xs text-qcm-muted">{label} · {ratio}</figcaption>
    </figure>
  );
}

export function AdForm({ initial }: { initial?: AdFormInitial }) {
  const router = useRouter();
  const editing = !!initial;
  const [place, setPlace] = useState<"dashboard" | "exam_calculator">(initial?.placements[0] === "exam_calculator" ? "exam_calculator" : "dashboard");
  const size = place === "dashboard" ? { pc: "1200 × 200 px (6:1)", pcR: "6:1", ph: "900 × 300 px (3:1)", phR: "3:1" } : { pc: "1456 × 90 px (or 728 × 90)", pcR: "about 16:1", ph: "640 × 100 px (or 320 × 50)", phR: "about 6:1" };
  const [wide, setWide] = useState<File | null>(null);
  const [mobile, setMobile] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const img = (m: boolean) => (initial?.hasImage ? `/api/ads/${initial.id}/image?v=${encodeURIComponent(initial.v.slice(-24))}${m ? "&m=1" : ""}` : null);

  return (
    <form
      data-testid="ad-form"
      className="flex flex-col gap-5"
      // onSubmit (not action=…): a failed save must keep what the admin typed
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          setMsg(null);
          if ([wide, mobile].some((f) => f && f.size > 2.5 * 1024 * 1024)) return setMsg({ ok: false, text: "Each picture must be smaller than 2.5 MB." });
          const r = editing ? await updateAd(initial!.id, fd) : await createAd(fd);
          if (!r.ok) return setMsg({ ok: false, text: r.error });
          if (!editing && r.id) router.push(`/dashboard/admin/ads/${r.id}`);
          else {
            setMsg({ ok: true, text: "Saved." });
            setWide(null);
            setMobile(null);
            form.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach((i) => (i.value = ""));
            router.refresh();
          }
        });
      }}
    >
      <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
        <p className="font-semibold text-foreground">The ad</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-foreground">
            Advertiser
            <input name="advertiser" defaultValue={initial?.advertiser ?? ""} placeholder="e.g. Librairie Médicale" className={input} data-testid="ad-advertiser" />
          </label>
          <label className="text-sm font-medium text-foreground">
            Short description (for blind users)
            <input name="title" defaultValue={initial?.title ?? ""} placeholder="e.g. -20% on medical books" className={input} />
          </label>
          <label className="text-sm font-medium text-foreground sm:col-span-2">
            Link (where a click goes)
            <input name="link_url" defaultValue={initial?.linkUrl ?? ""} placeholder="https://…" className={input} data-testid="ad-link-input" />
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
        <p className="font-semibold text-foreground">Where</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {([
            ["dashboard", "Dashboard banner", "Students' dashboard. Several ads take turns in the same banner."],
            ["exam_calculator", "Exam calculator strip", "Thin strip under the top bar of the exam calculator (open to everyone)."],
          ] as const).map(([v, l, d]) => (
            <label key={v} className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm ${place === v ? "border-qcm-blue bg-qcm-blue/5" : "border-qcm-line dark:border-white/15"}`}>
              <input type="radio" name="placements" value={v} checked={place === v} onChange={() => setPlace(v)} className="mt-0.5" data-testid={`ad-place-${v}`} />
              <span>
                <span className="font-semibold text-foreground">{l}</span>
                <span className="block text-xs text-qcm-muted">{d}</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
        <p className="font-semibold text-foreground">Pictures</p>
        <label className="mt-3 block text-sm font-medium text-foreground">
          Computer picture {editing ? "(choose one only to replace it)" : ""}
          <span className="block text-xs font-normal text-qcm-muted" data-testid="ad-size-hint">Best {size.pc}. JPG, PNG, WebP or GIF, up to 2.5 MB.</span>
          <input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setWide(e.target.files?.[0] ?? null)} className="mt-1 block text-sm" data-testid="ad-image" />
        </label>
        <Preview file={wide} url={img(false)} label="Computer" ratio={size.pcR} />
        <label className="mt-4 block text-sm font-medium text-foreground">
          Phone picture (optional)
          <span className="block text-xs font-normal text-qcm-muted">Best {size.ph}. Without it, phones show the computer picture (smaller).</span>
          <input type="file" name="image_mobile" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setMobile(e.target.files?.[0] ?? null)} className="mt-1 block text-sm" data-testid="ad-image-mobile" />
        </label>
        {initial?.hasMobile && !mobile ? (
          <>
            <Preview file={null} url={img(true)} label="Phone" ratio={size.phR} />
            <label className="mt-1 flex items-center gap-2 text-xs text-qcm-muted">
              <input type="checkbox" name="remove_mobile" value="1" /> Remove the phone picture
            </label>
          </>
        ) : (
          <Preview file={mobile} url={null} label="Phone" ratio={size.phR} />
        )}
      </section>

      <section className="rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10">
        <p className="font-semibold text-foreground">When</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-foreground">
            Starts (empty = now)
            <input type="date" name="starts_at" defaultValue={initial?.startsAt ?? ""} className={input} data-testid="ad-start" />
          </label>
          <label className="text-sm font-medium text-foreground">
            Ends (empty = until you stop it)
            <input type="date" name="ends_at" defaultValue={initial?.endsAt ?? ""} className={input} data-testid="ad-end" />
          </label>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm font-medium text-foreground">
          <input type="checkbox" name="active" value="1" defaultChecked={initial?.active ?? true} data-testid="ad-active" /> Running (untick to pause it)
        </label>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60" data-testid="ad-save">
          {pending ? "Saving…" : editing ? "Save" : "Publish the ad"}
        </button>
        {editing && (
          <button
            type="button"
            className="ml-auto text-sm font-semibold text-red-700"
            data-testid="ad-delete"
            onClick={() => {
              if (!window.confirm("Delete this ad? Its view and click counts are deleted too.")) return;
              start(async () => {
                const r = await deleteAd(initial!.id);
                if (r.ok) router.push("/dashboard/admin/ads");
              });
            }}
          >
            Delete
          </button>
        )}
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700"}`} data-testid="ad-msg">{msg.text}</p>}
    </form>
  );
}
