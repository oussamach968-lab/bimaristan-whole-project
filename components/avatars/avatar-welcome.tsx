"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { AvatarGrid } from "@/components/avatars/avatar-grid";
import { chooseAvatar } from "@/app/(app)/dashboard/settings/actions";

import { T } from "@/components/i18n/lang-provider";
/**
 * Shown once, the first time a student opens the app without a picture.
 * They pick one (or tap "Pick one for me"); it can be changed later in Settings.
 */
export function AvatarWelcome({ name }: { name: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);

  function save(src: string | null) {
    setError(null);
    start(async () => {
      const res = await chooseAvatar(src);
      if (res.ok) {
        setDone(true);
        router.refresh();
        // the sidebar reads the picture on load; reload once so it shows straight away
        window.location.reload();
      } else {
        setError(res.error);
      }
    });
  }

  if (done) return null;
  const first = name.trim().split(/\s+/)[0] || "";
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4" data-testid="avatar-welcome">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-welcome-title"
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-card p-5 shadow-2xl sm:rounded-2xl sm:p-7"
      >
        <h2 id="avatar-welcome-title" className="text-xl font-semibold text-foreground">
          {first ? `Welcome, ${first}!` : <T>{"Welcome!"}</T>} <T>Choose your avatar</T>
        </h2>
        <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/65">
          <T>This is the picture shown next to your name. You can change it any time in Settings, or use your own photo link there.</T>
        </p>

        <div className="mt-5">
          <AvatarGrid value={picked} onChange={setPicked} disabled={pending} />
        </div>

        {error ? (
          <p role="alert" className="mt-4 text-sm font-medium text-destructive">
            <T>{error}</T>
          </p>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => save(null)}
            disabled={pending}
            className="rounded-lg border border-qcm-line px-5 py-2.5 text-sm font-medium text-foreground hover:bg-black/5 disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5"
            data-testid="avatar-skip"
          >
            <T>Pick one for me</T>
          </button>
          <button
            type="button"
            onClick={() => picked && save(picked)}
            disabled={!picked || pending}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-qcm-blue px-6 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-50"
            data-testid="avatar-save"
          >
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null} <T>Continue</T>
          </button>
        </div>
      </div>
    </div>
  );
}
